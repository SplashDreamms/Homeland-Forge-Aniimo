import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Plus,
  Save,
  Search,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import { extractPrimarySourceLabel } from '../../db/auditEngine';
import type {
  AuditStatus,
  EntityType,
  FacilityRecord,
  FieldStatus,
} from '../../db/types';
import type { ReviewTranslationBundle } from '../../i18n/reviewTranslations';
import type { LanguageCode } from '../../i18n/translations';
import { CategoryEmblem } from './CategoryEmblem';
import type { CatalogFilterState } from './ItemsCatalogView';
import { PaginationBar } from './PaginationBar';
import {
  FieldStatusSelector,
  ParchmentCardStatus,
  RecordHistoryList,
  StatusReadout,
} from './StatusIndicator';

interface FacilitiesCatalogViewProps {
  t: ReviewTranslationBundle;
  language: LanguageCode;
  filters: CatalogFilterState;
  onChangeFilters: (next: Partial<CatalogFilterState>) => void;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onJumpToRecord: (entityType: EntityType, id: string) => void;
  onOpenCreateFacility: () => void;
}

const FACILITY_CATEGORIES = [
  'materials_production',
  'materials_processing',
  'item_production',
  'auxiliary',
  'aniimo_facility',
];

export function FacilitiesCatalogView({
  t,
  language,
  filters,
  onChangeFilters,
  selectedId,
  onSelectId,
  onJumpToRecord,
  onOpenCreateFacility,
}: FacilitiesCatalogViewProps) {
  const db = useDatabase();
  const [reviewerTab, setReviewerTab] = useState<'details' | 'history'>('details');
  const [draft, setDraft] = useState<FacilityRecord | null>(null);
  const [draftFieldStates, setDraftFieldStates] = useState<Record<string, FieldStatus>>({});
  const [draftAuditNotes, setDraftAuditNotes] = useState('');
  const [draftConflictNotes, setDraftConflictNotes] = useState('');
  const [draftAuditStatus, setDraftAuditStatus] = useState<AuditStatus>('unreviewed');
  const [abilitiesText, setAbilitiesText] = useState('');
  const [placementText, setPlacementText] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const prevSelectedIdRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  dirtyRef.current = dirty;
  savingRef.current = saving;

  const filteredFacilities = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = db.facilities.filter((fac) => {
      const ev = db.facilityEvals.get(fac.id);
      if (!ev) return true;
      if (filters.onlyNeedsAttention && !ev.needsAttention) return false;
      if (filters.categoryFilter !== 'all' && fac.category !== filters.categoryFilter) return false;
      if (filters.statusFilter === 'missing_info') {
        if (!ev.hasMissingRequired && !ev.issues.some((i) => i.severity === 'warning')) return false;
      } else if (filters.statusFilter === 'conflicts') {
        if (!ev.hasConflict) return false;
      } else if (filters.statusFilter !== 'all' && ev.computedStatus !== filters.statusFilter) {
        return false;
      }

      if (q) {
        const match =
          fac.name.en.toLowerCase().includes(q) ||
          fac.id.toLowerCase().includes(q) ||
          (fac.category || '').toLowerCase().includes(q) ||
          fac.home_abilities.join(' ').toLowerCase().includes(q);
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
        const sa = db.facilityEvals.get(a.id)?.computedStatus || '';
        const sb = db.facilityEvals.get(b.id)?.computedStatus || '';
        return sa.localeCompare(sb) || a.name.en.localeCompare(b.name.en);
      }
      return a.name.en.localeCompare(b.name.en);
    });
    return sorted;
  }, [db.facilities, db.facilityEvals, filters]);

  const totalPages = Math.max(1, Math.ceil(filteredFacilities.length / filters.pageSize));
  const safePage = Math.min(Math.max(1, filters.page), totalPages);
  const paginatedFacilities = useMemo(() => {
    const start = (safePage - 1) * filters.pageSize;
    return filteredFacilities.slice(start, start + filters.pageSize);
  }, [filteredFacilities, safePage, filters.pageSize]);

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

    const record = db.facilitiesById.get(selectedId);
    const meta = db.facilityMeta.get(selectedId);
    if (!record || !meta) {
      setDraft(null);
      return;
    }
    setDraft(JSON.parse(JSON.stringify(record)));
    setDraftFieldStates({ ...meta.fieldStates });
    setDraftAuditNotes(meta.auditNotes || '');
    setDraftConflictNotes(meta.conflictNotes || '');
    setDraftAuditStatus(meta.auditStatus);
    setAbilitiesText((record.home_abilities || []).join(', '));
    setPlacementText(
      record.placement_capacity_by_rv == null
        ? ''
        : typeof record.placement_capacity_by_rv === 'string'
          ? record.placement_capacity_by_rv
          : JSON.stringify(record.placement_capacity_by_rv),
    );
    setDirty(false);
    if (selectionChanged) {
      setReviewerTab('details');
    }
  }, [selectedId, db.facilitiesById, db.facilityMeta]);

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
    () => (selectedId ? filteredFacilities.findIndex((x) => x.id === selectedId) : -1),
    [filteredFacilities, selectedId],
  );
  const selectedEval = selectedId ? db.facilityEvals.get(selectedId) : undefined;
  const linkedRecipes = selectedId ? db.recipesByFacilityId.get(selectedId) || [] : [];
  const facilityHistory = useMemo(
    () =>
      selectedId
        ? db.overlay.history.filter(
            (h) => h.entityType === 'facility' && h.entityId === selectedId,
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

    let parsedPlacement: FacilityRecord['placement_capacity_by_rv'] = null;
    if (placementText.trim()) {
      try {
        parsedPlacement = JSON.parse(placementText);
      } catch {
        parsedPlacement = placementText.trim();
      }
    }
    const nextDraft: FacilityRecord = {
      ...draft,
      home_abilities: abilitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      placement_capacity_by_rv: parsedPlacement,
    };
    try {
      const res = await db.updateFacility(draft.id, nextDraft, {
        fieldStates: draftFieldStates,
        auditMetaPatch: {
          auditStatus: overrideStatus || draftAuditStatus,
          auditNotes: draftAuditNotes,
          conflictNotes: draftConflictNotes,
        },
        note: draftAuditNotes || 'Updated during Facility Review',
      });
      if (!res.ok) {
        setSaveError(res.error || 'Failed to write facilities.json');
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
    const record = db.facilitiesById.get(selectedId);
    const meta = db.facilityMeta.get(selectedId);
    if (!record || !meta) return;
    setDraft(JSON.parse(JSON.stringify(record)));
    setDraftFieldStates({ ...meta.fieldStates });
    setDraftAuditNotes(meta.auditNotes || '');
    setDraftConflictNotes(meta.conflictNotes || '');
    setDraftAuditStatus(meta.auditStatus);
    setDirty(false);
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !draft) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDraft({ ...draft, image_url: String(reader.result || '') });
      setDirty(true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function setFieldFlag(field: string, status: FieldStatus) {
    setDraftFieldStates((prev) => ({ ...prev, [field]: status }));
    setDirty(true);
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
            {t.nav.facilities}
          </h2>
          <span className="text-[#D9BD83]" aria-hidden="true">❧</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCreateFacility}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#F0D99C]/75 bg-gradient-to-b from-[#DFC384] to-[#C29C52] px-2.5 py-1 text-xs font-bold text-[#221307] shadow-xs hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.actions.newFacility}</span>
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
        <div className="relative lg:col-span-5">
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
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-3"
        >
          <option value="all">{t.filters.allCategories}</option>
          {FACILITY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={filters.statusFilter}
          onChange={(e) => updateFilter({ statusFilter: e.target.value })}
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-2"
        >
          <option value="all">Status: {t.filters.all}</option>
          <option value="unreviewed">{t.statuses.unreviewed}</option>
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
          className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2 py-1.5 text-xs text-[#F5EEDB] focus:border-[#D9BD83] focus:outline-none lg:col-span-2"
        >
          <option value="name">{t.filters.sortByName}</option>
          <option value="category">{t.filters.sortByCategory}</option>
          <option value="status">{t.filters.sortByStatus}</option>
        </select>
      </div>

      {/* Main Content */}
      <div className="forest-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
        {filteredFacilities.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded border border-[#D9BD83]/25 bg-[#111E14]/70 px-6 py-10 text-center">
            <p className="text-sm text-[#E6DEC8]">{t.common.noResults}</p>
          </div>
        ) : filters.viewMode === 'grid' ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {paginatedFacilities.map((fac) => {
              const ev = db.facilityEvals.get(fac.id)!;
              const linkedCount = (db.recipesByFacilityId.get(fac.id) || []).length;
              const isSelected = selectedId === fac.id;
              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => onSelectId(fac.id)}
                  className={`group relative flex cursor-pointer flex-col items-center justify-between rounded-[6px] border px-2.5 pt-2.5 pb-2 text-center transition-all ${
                    isSelected
                      ? 'border-[#FFF1C1] bg-gradient-to-b from-[#FCE6BC] via-[#F2CE92] to-[#E5B76E] ring-2 ring-[#D9BD83]'
                      : 'border-[#8E5D2D]/70 bg-gradient-to-b from-[#F5DBAF] via-[#ECC58A] to-[#DFB06B] shadow-[inset_0_1px_0_rgba(255,246,220,0.6),0_2px_6px_rgba(0,0,0,0.4)] hover:-translate-y-0.5 hover:border-[#D9BD83]'
                  }`}
                >
                  <span className="absolute top-1.5 right-1.5 font-mono text-[9.5px] font-bold tabular-nums text-[#5C3419]">
                    RV {fac.motorhome_unlock_level ?? 'Mod'}
                  </span>

                  <div className="mt-0.5 flex w-full min-w-0 flex-col items-center gap-1.5">
                    <CategoryEmblem imageUrl={fac.image_url} kind="facility" />
                    <div className="w-full min-w-0">
                      <h4 className="line-clamp-2 font-display-book text-[13px] font-bold leading-tight text-[#301807]">
                        {fac.name.en}
                      </h4>
                      <p className="mt-0.5 truncate font-mono text-[9.5px] text-[#6B401B]">
                        {linkedCount}
                        {fac.recipe_count_reference != null ? `/${fac.recipe_count_reference}` : ''}{' '}
                        recipes · Max {fac.max_level ?? 'null'}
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
                  <th className="px-3 py-2 font-semibold">Facility</th>
                  <th className="px-3 py-2 font-semibold">Category</th>
                  <th className="px-3 py-2 text-right font-semibold">Unlock RV</th>
                  <th className="px-3 py-2 text-right font-semibold">Max Lv</th>
                  <th className="px-3 py-2 font-semibold">Home Abilities</th>
                  <th className="px-3 py-2 text-right font-semibold">Recipes</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#829477]/15">
                {paginatedFacilities.map((fac) => {
                  const ev = db.facilityEvals.get(fac.id)!;
                  const linkedCount = (db.recipesByFacilityId.get(fac.id) || []).length;
                  return (
                    <tr
                      key={fac.id}
                      onClick={() => onSelectId(fac.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedId === fac.id ? 'bg-[#2C3F2F]' : 'hover:bg-[#1E2F21]'
                      }`}
                    >
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[#F5EEDB]">{fac.name.en}</div>
                        <div className="font-mono text-[10px] text-[#B7B9A7]">{fac.id}</div>
                      </td>
                      <td className="px-3 py-2 text-[#D8D3C2]">{fac.category}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#D9BD83]">
                        {fac.motorhome_unlock_level ?? fac.module_unlock_requirement ?? 'null'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#F5EEDB]">
                        {fac.max_level ?? 'null'}
                      </td>
                      <td className="px-3 py-2 text-[#B7B9A7]">
                        {fac.home_abilities.join(', ') || '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#B7B9A7]">
                        {linkedCount}
                        {fac.recipe_count_reference != null ? ` / ${fac.recipe_count_reference}` : ''}
                      </td>
                      <td className="px-3 py-2">
                        <StatusReadout status={ev.computedStatus} t={t} />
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
        totalItems={filteredFacilities.length}
        currentPage={safePage}
        pageSize={filters.pageSize}
        onPageChange={(page) => onChangeFilters({ page })}
        onPageSizeChange={(pageSize) => onChangeFilters({ pageSize, page: 1 })}
        language={language}
        entityNoun={language === 'pt-BR' ? 'instalações' : 'facilities'}
      />

      {/* Facility Reviewer Drawer (Preserved 100%) */}
      {selectedId && draft && selectedEval && (
        <div className="fixed inset-0 z-40 flex justify-end bg-[#0F1712]/70 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-3xl flex-col border-l border-[#D9BD83]/25 bg-[#18221C] text-[#F0EBDD] shadow-2xl">
            <div className="flex flex-col gap-3 border-b border-[#829477]/25 bg-[#202D24] px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="font-display-book text-2xl font-bold text-[#F0EBDD]">
                      {draft.name.en}
                    </h3>
                    <StatusReadout status={selectedEval.computedStatus} t={t} />
                    {dirty && <span className="text-xs text-[#D9BD83]">· Unsaved changes</span>}
                    {!dirty && savedFlash && (
                      <span className="text-xs font-semibold text-[#A9B99A]">✓ {t.common.saved}</span>
                    )}
                    {saveError && (
                      <span className="text-xs font-semibold text-[#E8A793]">⚠ {saveError}</span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-[#B7B9A7]">
                    Facility ID: {draft.id} · Source: {extractPrimarySourceLabel(draft.source)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t.actions.close}
                  onClick={() => onSelectId(null)}
                  className="cursor-pointer rounded p-1.5 text-[#B7B9A7] hover:bg-[#334337]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const prev =
                        selectedIndex > 0 ? selectedIndex - 1 : filteredFacilities.length - 1;
                      onSelectId(filteredFacilities[prev].id);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#829477]/35 bg-[#29382D] px-2.5 py-1.5 text-xs hover:bg-[#334337]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>{t.actions.previous}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (selectedIndex + 1) % filteredFacilities.length;
                      onSelectId(filteredFacilities[next].id);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#829477]/35 bg-[#29382D] px-2.5 py-1.5 text-xs text-[#D9BD83] hover:bg-[#334337]"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {dirty && (
                    <button
                      type="button"
                      onClick={discardDraft}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#C58E72]/45 px-2.5 py-1.5 text-xs text-[#C58E72]"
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
                  {t.common.historyTab} ({facilityHistory.length})
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {reviewerTab === 'history' ? (
                <RecordHistoryList
                  entries={facilityHistory}
                  onRestore={db.restoreHistoryEntry}
                  t={t}
                />
              ) : (
                <>
                  {selectedEval.issues.length > 0 && (
                    <div className="space-y-1.5 rounded-lg border border-[#D9BD83]/30 bg-[#202D24] p-3.5 text-xs">
                      <div className="flex items-center gap-2 font-semibold text-[#D9BD83]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Facility Audit Notes ({selectedEval.issues.length})</span>
                      </div>
                      {selectedEval.issues.map((iss, idx) => (
                        <p key={idx} className="text-[#B7B9A7]">
                          <span className="text-[#F0EBDD]">{iss.label}:</span> {iss.detail}
                        </p>
                      ))}
                    </div>
                  )}

                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                      1. Identification & Motorhome Unlock
                    </h4>
                    <p className="text-xs text-[#B7B9A7]">
                      Note: <span className="text-[#F0EBDD]">Motorhome Unlock Level</span> is the catalog progression gate, strictly separate from how many copies a player currently owns or places on their homestead.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Name (EN)</label>
                        <input
                          type="text"
                          value={draft.name.en}
                          onChange={(e) => {
                            setDraft({ ...draft, name: { ...draft.name, en: e.target.value } });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm text-[#F0EBDD]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Category</label>
                        <select
                          value={draft.category || 'materials_processing'}
                          onChange={(e) => {
                            setDraft({ ...draft, category: e.target.value });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-sm text-[#F0EBDD]"
                        >
                          {FACILITY_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">
                            Unlock RV Level (catalog gate)
                          </label>
                          <FieldStatusSelector
                            status={draftFieldStates['motorhome_unlock_level']}
                            onChange={(s) => setFieldFlag('motorhome_unlock_level', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="number"
                          value={draft.motorhome_unlock_level ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              motorhome_unlock_level:
                                e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-xs text-[#B7B9A7]">Max Level (blank = null)</label>
                          <FieldStatusSelector
                            status={draftFieldStates['max_level']}
                            onChange={(s) => setFieldFlag('max_level', s)}
                            t={t}
                          />
                        </div>
                        <input
                          type="number"
                          value={draft.max_level ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              max_level: e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Module Unlock Requirement
                        </label>
                        <input
                          type="text"
                          value={draft.module_unlock_requirement ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              module_unlock_requirement: e.target.value || null,
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm text-[#F0EBDD]"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Image (URL or Upload)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={draft.image_url ?? ''}
                            placeholder="https://..."
                            onChange={(e) => {
                              setDraft({ ...draft, image_url: e.target.value || null });
                              setDirty(true);
                            }}
                            className="flex-1 rounded border border-[#829477]/30 bg-[#18221C] px-2.5 py-1.5 text-xs text-[#F0EBDD]"
                          />
                          <input
                            ref={fileUploadRef}
                            type="file"
                            accept="image/*"
                            onChange={handleImageUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileUploadRef.current?.click()}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#829477]/35 bg-[#29382D] px-2.5 py-1.5 text-xs hover:bg-[#334337]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                      2. Technical Capacity, Slots & Abilities
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Production Capacity
                        </label>
                        <input
                          type="number"
                          value={draft.capacity ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              capacity: e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Aniimo Slots</label>
                        <input
                          type="number"
                          value={draft.aniimo_slots ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              aniimo_slots: e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Energy</label>
                        <input
                          type="number"
                          value={draft.energy ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({
                              ...draft,
                              energy: e.target.value === '' ? null : Number(e.target.value),
                            });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm tabular-nums text-[#F0EBDD]"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Accepted Home Abilities (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={abilitiesText}
                          onChange={(e) => {
                            setAbilitiesText(e.target.value);
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-sm text-[#F0EBDD]"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-xs text-[#B7B9A7]">
                          Placement Capacity by RV Level (JSON or notes; leave blank for null)
                        </label>
                        <input
                          type="text"
                          value={placementText}
                          placeholder='null (e.g. {"1": 1, "10": 2})'
                          onChange={(e) => {
                            setPlacementText(e.target.value);
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 font-mono text-xs text-[#F0EBDD]"
                        />
                      </div>
                    </div>
                  </section>

                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                      3. Linked Recipes ({linkedRecipes.length} in catalog
                      {draft.recipe_count_reference != null
                        ? ` / ${draft.recipe_count_reference} in reference`
                        : ''}
                      )
                    </h4>
                    {linkedRecipes.length === 0 ? (
                      <p className="text-xs text-[#B7B9A7]">
                        No recipe records currently linked to this facility.
                      </p>
                    ) : (
                      <div className="grid gap-1.5 sm:grid-cols-2 text-xs">
                        {linkedRecipes.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => onJumpToRecord('recipe', r.id)}
                            className="cursor-pointer rounded border border-[#829477]/20 bg-[#18221C] px-3 py-2 text-left text-[#A9B99A] hover:border-[#D9BD83]/45 hover:text-[#D9BD83]"
                          >
                            {db.itemsById.get(r.output_item_id)?.name.en || r.output_item_id} (Lv{' '}
                            {r.facility_level_required ?? '?'})
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3 rounded-lg border border-[#829477]/22 bg-[#202D24] p-4">
                    <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                      4. Audit Status & Notes
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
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
                      <div>
                        <label className="mb-1 block text-xs text-[#B7B9A7]">Build / Upgrade Notes</label>
                        <input
                          type="text"
                          value={draft.upgrade_notes ?? ''}
                          placeholder={t.common.nullUnknown}
                          onChange={(e) => {
                            setDraft({ ...draft, upgrade_notes: e.target.value || null });
                            setDirty(true);
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#18221C] px-3 py-1.5 text-xs text-[#F0EBDD]"
                        />
                      </div>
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
