import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import {
  extractPrimarySourceLabel,
  findCandidateItemId,
} from '../../db/auditEngine';
import type {
  EntityType,
  ItemRecord,
} from '../../db/types';
import type { ReviewTranslationBundle } from '../../i18n/reviewTranslations';
import type { LanguageCode } from '../../i18n/translations';
import { CategoryEmblem } from './CategoryEmblem';
import {
  ItemDetailSheet,
  type ItemSheetSavePayload,
  type UsedInRecipeRow,
} from './detail/ItemDetailSheet';
import { getLocalizedText } from './detail/types';
import { PaginationBar } from './PaginationBar';

export interface CatalogFilterState {
  search: string;
  statusFilter: string;
  categoryFilter: string;
  availabilityFilter: string;
  onlyNeedsAttention: boolean;
  optimizerEligibleOnly?: boolean;
  brokenRefsOnly?: boolean;
  recentlyAddedOnly?: boolean;
  facilityFilter?: string;
  sortBy: 'name' | 'category' | 'status' | 'date';
  viewMode: 'grid' | 'table';
  page: number;
  pageSize: number;
}

interface ItemsCatalogViewProps {
  t: ReviewTranslationBundle;
  language: LanguageCode;
  filters: CatalogFilterState;
  onChangeFilters: (next: Partial<CatalogFilterState>) => void;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onJumpToRecord: (entityType: EntityType, id: string) => void;
  onOpenCreateItem: () => void;
}

export function ItemsCatalogView({
  t,
  language,
  filters,
  onChangeFilters,
  selectedId,
  onSelectId,
  onJumpToRecord,
  onOpenCreateItem,
}: ItemsCatalogViewProps) {
  const db = useDatabase();
  const [draft, setDraft] = useState<ItemRecord | null>(null);
  const [dirty, setDirty] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [sheetSaving, setSheetSaving] = useState(false);
  const [sheetSaveError, setSheetSaveError] = useState<string | null>(null);
  const unsavedDraftsRef = useRef<Map<string, ItemRecord>>(new Map());
  const savedTimerRef = useRef<number | null>(null);
  const prevSelectedIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  dirtyRef.current = dirty;
  savingRef.current = sheetSaving;

  const categories = useMemo(() => {
    const set = new Set(db.items.map((i) => i.category || 'unknown'));
    return Array.from(set).sort();
  }, [db.items]);

  const filteredItems = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = db.items.filter((item) => {
      const ev = db.itemEvals.get(item.id);
      const meta = db.itemMeta.get(item.id);
      if (!ev || !meta) return true;

      if (filters.onlyNeedsAttention && !ev.needsAttention) return false;
      if (filters.categoryFilter !== 'all' && (item.category || 'unknown') !== filters.categoryFilter) {
        return false;
      }
      if (filters.availabilityFilter !== 'all' && item.availability !== filters.availabilityFilter) {
        return false;
      }

      if (filters.statusFilter === 'missing_info') {
        if (!ev.hasMissingRequired && !ev.issues.some((i) => i.severity === 'warning')) {
          return false;
        }
      } else if (filters.statusFilter === 'conflicts') {
        if (!ev.hasConflict) return false;
      } else if (filters.statusFilter !== 'all' && ev.computedStatus !== filters.statusFilter) {
        return false;
      }

      if (q) {
        const src = extractPrimarySourceLabel(item.source).toLowerCase();
        const missingStr = ev.issues.map((i) => `${i.label} ${i.field || ''}`).join(' ').toLowerCase();
        const match =
          item.name.en.toLowerCase().includes(q) ||
          (item.name['pt-BR'] || '').toLowerCase().includes(q) ||
          (item.name.es || '').toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q) ||
          src.includes(q) ||
          missingStr.includes(q);
        if (!match) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (filters.sortBy === 'category') {
        return (a.category || '').localeCompare(b.category || '') || a.name.en.localeCompare(b.name.en);
      }
      if (filters.sortBy === 'status') {
        const sa = db.itemEvals.get(a.id)?.computedStatus || '';
        const sb = db.itemEvals.get(b.id)?.computedStatus || '';
        return sa.localeCompare(sb) || a.name.en.localeCompare(b.name.en);
      }
      if (filters.sortBy === 'date') {
        const da = db.itemMeta.get(a.id)?.reviewedAt || '';
        const dbDate = db.itemMeta.get(b.id)?.reviewedAt || '';
        return dbDate.localeCompare(da) || a.name.en.localeCompare(b.name.en);
      }
      return a.name.en.localeCompare(b.name.en);
    });
    return sorted;
  }, [db.items, db.itemEvals, db.itemMeta, filters]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / filters.pageSize));
  const safePage = Math.min(Math.max(1, filters.page), totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * filters.pageSize;
    return filteredItems.slice(start, start + filters.pageSize);
  }, [filteredItems, safePage, filters.pageSize]);

  useEffect(() => {
    const selectionChanged = prevSelectedIdRef.current !== selectedId;
    prevSelectedIdRef.current = selectedId;

    if (selectionChanged) {
      setSavedFlash(false);
      setSheetSaveError(null);
    }

    if (!selectedId) {
      setDraft(null);
      setDirty(false);
      return;
    }

    if (!selectionChanged && (dirtyRef.current || savingRef.current)) {
      return;
    }

    const cachedUnsaved = unsavedDraftsRef.current.get(selectedId);
    if (cachedUnsaved) {
      setDraft(JSON.parse(JSON.stringify(cachedUnsaved)));
      setDirty(true);
      return;
    }
    const record = db.itemsById.get(selectedId);
    if (!record) {
      setDraft(null);
      return;
    }
    setDraft(JSON.parse(JSON.stringify(record)));
    setDirty(false);
  }, [selectedId, db.itemsById]);

  useEffect(() => {
    const hasPendingWork = dirty || sheetSaving || db.saving;
    if (!hasPendingWork) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty, sheetSaving, db.saving]);

  const producedByRecipes = selectedId ? db.recipesByOutputId.get(selectedId) || [] : [];

  const usedInRecipes = useMemo<UsedInRecipeRow[]>(() => {
    if (!selectedId) return [];
    const seen = new Set<string>();
    const rows: UsedInRecipeRow[] = [];

    for (const r of db.recipes) {
      if (!Array.isArray(r.ingredients)) continue;
      let matchedQty: number | null = null;
      let matched = false;
      for (const ing of r.ingredients) {
        if (ing.item_id === selectedId) {
          matched = true;
          matchedQty = ing.quantity ?? null;
          break;
        }
        if (
          !db.itemsById.has(ing.item_id) &&
          findCandidateItemId(ing.item_id, ing.display_name, db.itemsById, db.items) ===
            selectedId
        ) {
          matched = true;
          matchedQty = ing.quantity ?? null;
          break;
        }
      }
      if (matched && !seen.has(r.id)) {
        seen.add(r.id);
        rows.push({ recipe: r, usedQuantity: matchedQty });
      }
    }
    return rows;
  }, [selectedId, db.recipes, db.itemsById, db.items]);

  function persistCurrentSnapshotToRef() {
    if (!selectedId || !draft || !dirty) return;
    unsavedDraftsRef.current.set(selectedId, JSON.parse(JSON.stringify(draft)));
  }

  function selectWithUnsavedPreservation(nextId: string | null) {
    persistCurrentSnapshotToRef();
    onSelectId(nextId);
  }

  async function saveDraft(payload: ItemSheetSavePayload): Promise<boolean> {
    if (!draft || savingRef.current) return false;
    savingRef.current = true;
    setSheetSaving(true);
    setSheetSaveError(null);
    setSavedFlash(false);

    try {
      const promises: Array<Promise<{ ok: boolean; error?: string }>> = [];

      promises.push(
        db.updateItem(draft.id, draft, {
          note: 'Updated via Item Detail Sheet',
        }),
      );

      if (payload.modifiedPrimaryRecipe) {
        if (payload.isNewPrimaryRecipe) {
          promises.push(
            db.createRecipe(
              payload.modifiedPrimaryRecipe,
              'Created production recipe via Item Detail Sheet',
            ),
          );
        } else {
          promises.push(
            db.updateRecipe(
              payload.modifiedPrimaryRecipe.id,
              payload.modifiedPrimaryRecipe,
              {
                note: 'Updated production fields via Item Detail Sheet',
              },
            ),
          );
        }
      }

      if (payload.modifiedUsedInRecipes.length > 0) {
        for (const rec of payload.modifiedUsedInRecipes) {
          promises.push(
            db.updateRecipe(rec.id, rec, {
              note: 'Updated recipe usage via Item Detail Sheet',
            }),
          );
        }
      }

      const results = await Promise.all(promises);
      const failed = results.find((r) => !r.ok);
      if (failed) {
        setSheetSaveError(failed.error || 'Falha ao gravar alterações no arquivo JSON.');
        return false;
      }

      unsavedDraftsRef.current.delete(draft.id);
      dirtyRef.current = false;
      setDirty(false);
      setSavedFlash(true);
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        setSavedFlash(false);
      }, 3500);
      return true;
    } catch (err) {
      setSheetSaveError(
        err instanceof Error ? err.message : 'Falha ao gravar alterações no arquivo JSON.',
      );
      return false;
    } finally {
      savingRef.current = false;
      setSheetSaving(false);
    }
  }

  function updateFilter(patch: Partial<CatalogFilterState>) {
    onChangeFilters({ ...patch, page: patch.page ?? 1 });
  }

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-hidden">
      {/* Ornate Board Header: Catalog Title + New Item */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[#D9BD83]" aria-hidden="true">❧</span>
          <h2 className="font-display-book text-xl font-bold text-[#F5E6C4] sm:text-2xl">
            {t.nav.items}
          </h2>
          <span className="text-[#D9BD83]" aria-hidden="true">❧</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCreateItem}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#F0D99C]/75 bg-gradient-to-b from-[#DFC384] to-[#C29C52] px-2.5 py-1 text-xs font-bold text-[#221307] shadow-xs hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.actions.newItem}</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Row */}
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
          value={filters.categoryFilter}
          onChange={(e) => updateFilter({ categoryFilter: e.target.value })}
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-2"
        >
          <option value="all">{t.filters.allCategories}</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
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
          <option value="conflicts">Conflicts</option>
        </select>

        <div className="flex items-center gap-1.5 lg:col-span-2">
          <select
            value={filters.sortBy}
            onChange={(e) =>
              updateFilter({ sortBy: e.target.value as CatalogFilterState['sortBy'] })
            }
            className="w-full rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none"
          >
            <option value="name">{t.filters.sortByName}</option>
            <option value="category">{t.filters.sortByCategory}</option>
            <option value="status">{t.filters.sortByStatus}</option>
            <option value="date">{t.filters.sortByDate}</option>
          </select>
          <button
            type="button"
            title={t.filters.onlyNeedsAttention}
            aria-label={t.filters.onlyNeedsAttention}
            onClick={() => updateFilter({ onlyNeedsAttention: !filters.onlyNeedsAttention })}
            className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded border px-2 py-1.5 transition-colors ${
              filters.onlyNeedsAttention
                ? 'border-[#D9BD83] bg-[#D9BD83]/25 text-[#F5E6C4]'
                : 'border-[#D9BD83]/35 bg-[#101D13]/85 text-[#D9BD83]/75 hover:text-[#F5E6C4]'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content Area inside Green Board */}
      <div className="forest-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
        {filteredItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded border border-[#D9BD83]/25 bg-[#111E14]/70 px-6 py-10 text-center">
            <p className="text-sm text-[#E6DEC8]">{t.common.noResults}</p>
            <button
              type="button"
              onClick={() =>
                updateFilter({
                  search: '',
                  statusFilter: 'all',
                  categoryFilter: 'all',
                  availabilityFilter: 'all',
                  onlyNeedsAttention: false,
                })
              }
              className="mt-3 cursor-pointer rounded border border-[#D9BD83]/50 px-3 py-1.5 text-xs font-medium text-[#D9BD83] hover:bg-[#1E3122]"
            >
              {t.common.resetFilters}
            </button>
          </div>
        ) : (
          <div
            className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6 md:gap-[0.5cqw] ${
              paginatedItems.length <= 24 ? 'md:h-full md:grid-rows-4' : ''
            }`}
          >
            {paginatedItems.map((item) => {
              const ev = db.itemEvals.get(item.id)!;
              const meta = db.itemMeta.get(item.id);
              const isSelected = selectedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectId(item.id)}
                  className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-[6px] border px-2.5 py-2.5 text-center transition-all md:px-[0.55cqw] md:py-[0.28cqw] ${
                    isSelected
                      ? 'border-[#FFF1C1] bg-gradient-to-b from-[#FCE6BC] via-[#F2CE92] to-[#E5B76E] ring-2 ring-[#D9BD83]'
                      : 'border-[#8E5D2D]/70 bg-gradient-to-b from-[#F5DBAF] via-[#ECC58A] to-[#DFB06B] shadow-[inset_0_1px_0_rgba(255,246,220,0.6),0_2px_6px_rgba(0,0,0,0.4)] hover:-translate-y-0.5 hover:border-[#D9BD83]'
                  }`}
                >
                  <span
                    className="absolute top-1.5 right-1.5 text-[#7A4B1E]/65"
                    title={meta?.isFavorite ? t.detailSheet.states.favoriteOn : item.availability}
                  >
                    <Star
                      className={`h-3 w-3 ${
                        meta?.isFavorite || meta?.modifiedInAudit || ev.computedStatus === 'verified'
                          ? 'fill-[#D99B26] text-[#7A4B1E]'
                          : ''
                      }`}
                    />
                  </span>

                  <div className="flex w-full min-w-0 flex-col items-center gap-1.5 md:gap-[0.22cqw] [&_img]:h-14 [&_img]:w-14 md:[&_img]:h-[2.85cqw] md:[&_img]:w-[2.85cqw] [&>div]:h-14 [&>div]:w-14 md:[&>div]:h-[2.85cqw] md:[&>div]:w-[2.85cqw] [&>div>svg]:h-8 [&>div>svg]:w-8 md:[&>div>svg]:h-[1.8cqw] md:[&>div>svg]:w-[1.8cqw]">
                    <CategoryEmblem
                      category={item.category}
                      imageUrl={item.image_url}
                      kind="item"
                      size="lg"
                      frameless
                    />
                    <div className="w-full min-w-0">
                      <h4 className="line-clamp-2 font-display-book text-[15px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-[#281204] sm:text-[16px] md:text-[clamp(11px,0.88cqw,15px)]">
                        {getLocalizedText(item.name, language, item.id)}
                      </h4>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      <PaginationBar
        totalItems={filteredItems.length}
        currentPage={safePage}
        pageSize={filters.pageSize}
        onPageChange={(page) => onChangeFilters({ page })}
        onPageSizeChange={(pageSize) => onChangeFilters({ pageSize, page: 1 })}
        language={language}
        entityNoun={language === 'pt-BR' ? 'itens' : 'items'}
      />

      {/* Reconstructed Parchment Item Detail Sheet (Docked Right with Slide Animation) */}
      <AnimatePresence>
        {selectedId && draft && (
          <ItemDetailSheet
            key="item-detail-sheet"
            draft={draft}
            events={db.events}
            itemsById={db.itemsById}
            allItems={db.items}
            facilitiesById={db.facilitiesById}
            allFacilities={db.facilities}
            allRecipes={db.recipes}
            producedByRecipes={producedByRecipes}
            usedInRecipes={usedInRecipes}
            dirty={dirty}
            saving={sheetSaving}
            saveError={sheetSaveError}
            savedFlash={savedFlash}
            language={language}
            t={t}
            onChangeDraft={(patch) => {
              setSheetSaveError(null);
              setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
              setDirty(true);
            }}
            onSave={saveDraft}
            onJumpToRecord={(type, id) => {
              persistCurrentSnapshotToRef();
              onJumpToRecord(type, id);
            }}
            onClose={() => selectWithUnsavedPreservation(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
