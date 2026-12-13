import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  computeDashboardMetrics,
  createDefaultAuditMeta,
  evaluateEvent,
  evaluateFacility,
  evaluateItem,
  evaluateRecipe,
} from './auditEngine';
import {
  clearBrowserMirror,
  computeAuditSignature,
  computeCatalogSignature,
  readBrowserMirror,
  writeBrowserMirror,
} from './browserMirror';
import { unsealTransportEnvelope } from './transportSeal';
import { withActiveEventCatalog } from '../optimizer/eventCatalog';
import type {
  AuditDashboardMetrics,
  AuditOverlayState,
  AuditStatus,
  BaselineBundle,
  EntityAuditEvaluation,
  EntityType,
  EventRecord,
  FacilityRecord,
  FieldStatus,
  HistoryEntry,
  ItemRecord,
  RecipeRecord,
  RecordAuditMeta,
} from './types';

function emptyAuditStore(): AuditOverlayState {
  return {
    schemaVersion: 1,
    auditVersion: 1,
    updatedAt: new Date().toISOString(),
    itemsOverlay: {},
    recipesOverlay: {},
    facilitiesOverlay: {},
    eventsOverlay: {},
    createdItems: [],
    createdRecipes: [],
    createdFacilities: [],
    createdEvents: [],
    auditMeta: {
      item: {},
      recipe: {},
      facility: {},
      event: {},
    },
    history: [],
  };
}

function mergeRecord<T extends Record<string, any>>(base: T, patch?: Partial<T>): T {
  if (!patch) return base;
  const result = { ...base, ...patch };
  for (const key of ['name', 'description'] as const) {
    if (
      key in base &&
      key in patch &&
      base[key] &&
      patch[key] &&
      typeof base[key] === 'object' &&
      typeof patch[key] === 'object' &&
      !Array.isArray(base[key]) &&
      !Array.isArray(patch[key])
    ) {
      (result as Record<string, unknown>)[key] = {
        ...(base[key] as object),
        ...(patch[key] as object),
      };
    }
  }
  if ('season_order' in base || 'season_order' in patch) {
    const baseSO = (base as { season_order?: Record<string, unknown> | null }).season_order;
    const patchSO = (patch as { season_order?: Record<string, unknown> | null }).season_order;
    if (patchSO !== undefined) {
      (result as Record<string, unknown>).season_order =
        patchSO === null ? null : { ...(baseSO || {}), ...patchSO };
    }
  }
  return result;
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  if (!path.includes('.')) return obj[path];
  const parts = path.split('.');
  let curr: unknown = obj;
  for (const p of parts) {
    if (curr && typeof curr === 'object') {
      curr = (curr as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return curr;
}

function applyNestedPatch(
  obj: Record<string, unknown>,
  path: string,
  val: unknown,
): Record<string, unknown> {
  if (!path.includes('.')) {
    return { ...obj, [path]: val };
  }
  const [head, ...rest] = path.split('.');
  const child =
    obj[head] && typeof obj[head] === 'object'
      ? { ...(obj[head] as Record<string, unknown>) }
      : {};
  return {
    ...obj,
    [head]: applyNestedPatch(child, rest.join('.'), val),
  };
}

function flattenDiffFields(
  prevObj: Record<string, unknown>,
  nextObj: Record<string, unknown>,
  prefix = '',
): Array<{ field: string; previousValue: unknown; newValue: unknown }> {
  const diffs: Array<{ field: string; previousValue: unknown; newValue: unknown }> = [];
  const keys = new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]);
  for (const key of keys) {
    const fieldPath = prefix ? `${prefix}.${key}` : key;
    const prevVal = prevObj[key];
    const nextVal = nextObj[key];
    if (deepEqual(prevVal, nextVal)) continue;

    if (
      (key === 'name' || key === 'description') &&
      prevVal &&
      nextVal &&
      typeof prevVal === 'object' &&
      typeof nextVal === 'object' &&
      !Array.isArray(prevVal) &&
      !Array.isArray(nextVal)
    ) {
      diffs.push(
        ...flattenDiffFields(
          prevVal as Record<string, unknown>,
          nextVal as Record<string, unknown>,
          fieldPath,
        ),
      );
    } else {
      diffs.push({ field: fieldPath, previousValue: prevVal, newValue: nextVal });
    }
  }
  return diffs;
}

function extractModifiedPatch<T extends Record<string, unknown>>(
  prevObj: T,
  patch: Partial<T>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(patch)) {
    if (key === 'id' || val === undefined) continue;
    if (
      (key === 'name' || key === 'description') &&
      prevObj[key] &&
      typeof prevObj[key] === 'object' &&
      !Array.isArray(prevObj[key]) &&
      val &&
      typeof val === 'object' &&
      !Array.isArray(val)
    ) {
      const objDiff: Record<string, unknown> = {};
      const prevNested = prevObj[key] as Record<string, unknown>;
      for (const [lang, lVal] of Object.entries(val as Record<string, unknown>)) {
        if (!deepEqual(prevNested[lang], lVal)) {
          objDiff[lang] = lVal;
        }
      }
      if (Object.keys(objDiff).length > 0) {
        out[key] = objDiff;
      }
    } else if (!deepEqual(prevObj[key], val)) {
      out[key] = val;
    }
  }
  return out;
}

export interface MutationResult {
  ok: boolean;
  error?: string;
  readOnly?: boolean;
  sourceFile?: string;
}

export interface PersistenceInfo {
  writable: boolean;
  environment: 'development' | 'production';
  files: Record<EntityType, string>;
}

export interface PendingFallbackFile {
  filename: string;
  content: string;
}

export interface CodeVerificationReport {
  status: 'certified' | 'browser_only' | 'error';
  syncedNow: boolean;
  writable: boolean;
  vaultFilesPresent: boolean;
  environment: 'development' | 'production';
  checkedAt: string;
  diskCounts: { items: number; recipes: number };
  clientCounts: { items: number; recipes: number };
  customCreatedItems: Array<{ id: string; namePt: string; nameEn: string }>;
  customCreatedRecipes: Array<{
    id: string;
    outputItemId: string;
    namePt: string;
    nameEn: string;
    facilityId: string;
  }>;
  editedRecipesCount: number;
  error?: string;
}

async function parseApiJson<T>(res: Response): Promise<T> {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    const text = await res.text().catch(() => '');
    if (res.redirected || text.includes('<html') || text.includes('<!DOCTYPE')) {
      throw new Error(
        `Sessão expirada ou redirecionada pelo servidor (HTTP ${res.status}). Recarregue a página e tente novamente.`,
      );
    }
    throw new Error(`Resposta inesperada do servidor (HTTP ${res.status}).`);
  }
  const raw = await res.json();
  return unsealTransportEnvelope<T>(raw);
}

export interface ResolvedDatabase {
  loading: boolean;
  saving: boolean;
  saveError: string | null;
  lastSavedAt: string | null;
  lastSavedFile: string | null;
  persistenceInfo: PersistenceInfo;
  pendingFallbackFile: PendingFallbackFile | null;
  browserMirrorSynced: boolean;
  browserMirrorRestoredAt: string | null;
  baseline: BaselineBundle | null;
  overlay: AuditOverlayState;

  items: ItemRecord[];
  recipes: RecipeRecord[];
  facilities: FacilityRecord[];
  events: EventRecord[];

  itemsById: Map<string, ItemRecord>;
  recipesById: Map<string, RecipeRecord>;
  facilitiesById: Map<string, FacilityRecord>;
  eventsById: Map<string, EventRecord>;

  baselineItemsById: Map<string, ItemRecord>;
  baselineRecipesById: Map<string, RecipeRecord>;
  baselineFacilitiesById: Map<string, FacilityRecord>;
  baselineEventsById: Map<string, EventRecord>;

  recipesByOutputId: Map<string, RecipeRecord[]>;
  recipesByIngredientId: Map<string, RecipeRecord[]>;
  recipesByFacilityId: Map<string, RecipeRecord[]>;

  itemMeta: Map<string, RecordAuditMeta>;
  recipeMeta: Map<string, RecordAuditMeta>;
  facilityMeta: Map<string, RecordAuditMeta>;
  eventMeta: Map<string, RecordAuditMeta>;

  itemEvals: Map<string, EntityAuditEvaluation>;
  recipeEvals: Map<string, EntityAuditEvaluation>;
  facilityEvals: Map<string, EntityAuditEvaluation>;
  eventEvals: Map<string, EntityAuditEvaluation>;

  metrics: AuditDashboardMetrics;

  updateItem: (
    id: string,
    patch: Partial<ItemRecord>,
    options?: {
      fieldStates?: Record<string, FieldStatus>;
      auditMetaPatch?: Partial<RecordAuditMeta>;
      note?: string;
      changeSource?: HistoryEntry['changeSource'];
    },
  ) => Promise<MutationResult>;
  updateRecipe: (
    id: string,
    patch: Partial<RecipeRecord>,
    options?: {
      fieldStates?: Record<string, FieldStatus>;
      auditMetaPatch?: Partial<RecordAuditMeta>;
      note?: string;
      changeSource?: HistoryEntry['changeSource'];
    },
  ) => Promise<MutationResult>;
  updateFacility: (
    id: string,
    patch: Partial<FacilityRecord>,
    options?: {
      fieldStates?: Record<string, FieldStatus>;
      auditMetaPatch?: Partial<RecordAuditMeta>;
      note?: string;
      changeSource?: HistoryEntry['changeSource'];
    },
  ) => Promise<MutationResult>;
  updateEvent: (
    id: string,
    patch: Partial<EventRecord>,
    options?: {
      fieldStates?: Record<string, FieldStatus>;
      auditMetaPatch?: Partial<RecordAuditMeta>;
      note?: string;
      changeSource?: HistoryEntry['changeSource'];
    },
  ) => Promise<MutationResult>;

  createItem: (record: ItemRecord, note?: string) => Promise<MutationResult>;
  createRecipe: (record: RecipeRecord, note?: string) => Promise<MutationResult>;
  createFacility: (record: FacilityRecord, note?: string) => Promise<MutationResult>;
  createEvent: (record: EventRecord, note?: string) => Promise<MutationResult>;

  setFieldStatus: (
    entityType: EntityType,
    id: string,
    field: string,
    status: FieldStatus,
  ) => void;
  setRecordAuditStatus: (
    entityType: EntityType,
    id: string,
    status: AuditStatus,
    note?: string,
  ) => void;
  toggleFavorite: (entityType: EntityType, id: string) => void;

  restoreHistoryEntry: (entryId: string) => void;
  resetToBaseline: () => Promise<void>;
  exportAuditBundle: () => string;
  exportSourceJsonFile: (entityType: EntityType) => string;
  importAuditBundle: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  verifyAndSyncCodePersistence: () => Promise<CodeVerificationReport>;
}

const DatabaseContext = createContext<ResolvedDatabase | null>(null);

const DEFAULT_PERSISTENCE_INFO: PersistenceInfo = {
  writable: true,
  environment: 'development',
  files: {
    item: 'items.json',
    recipe: 'recipes.json',
    facility: 'facilities.json',
    event: 'events.json',
  },
};

export function DatabaseProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [lastSavedFile, setLastSavedFile] = useState<string | null>(null);
  const [persistenceInfo, setPersistenceInfo] = useState<PersistenceInfo>(DEFAULT_PERSISTENCE_INFO);
  const [pendingFallbackFile, setPendingFallbackFile] = useState<PendingFallbackFile | null>(null);
  const [browserMirrorSynced, setBrowserMirrorSynced] = useState(false);
  const [browserMirrorRestoredAt, setBrowserMirrorRestoredAt] = useState<string | null>(null);

  const [baseline, setBaseline] = useState<BaselineBundle | null>(null);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [facilities, setFacilities] = useState<FacilityRecord[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [overlay, setOverlay] = useState<AuditOverlayState>(emptyAuditStore);

  const requestQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendingWritesRef = useRef(0);
  const baseCatalogSigRef = useRef<string>('');
  const baseDatasetVersionRef = useRef<string>('');
  const liveDataRef = useRef<{
    items: ItemRecord[];
    recipes: RecipeRecord[];
    facilities: FacilityRecord[];
    events: EventRecord[];
    overlay: AuditOverlayState;
  }>({
    items: [],
    recipes: [],
    facilities: [],
    events: [],
    overlay: emptyAuditStore(),
  });

  const syncLiveAndMirror = useCallback(
    (
      nextPartial: Partial<{
        items: ItemRecord[];
        recipes: RecipeRecord[];
        facilities: FacilityRecord[];
        events: EventRecord[];
        overlay: AuditOverlayState;
      }>,
      persistToIndexedDb = true,
    ) => {
      const mergedLive = withActiveEventCatalog({
        items: nextPartial.items ?? liveDataRef.current.items,
        recipes: nextPartial.recipes ?? liveDataRef.current.recipes,
        events: nextPartial.events ?? liveDataRef.current.events,
      });
      const next = {
        ...liveDataRef.current,
        ...nextPartial,
        ...(nextPartial.items !== undefined ? { items: mergedLive.items } : {}),
        ...(nextPartial.recipes !== undefined ? { recipes: mergedLive.recipes } : {}),
        ...(nextPartial.events !== undefined ? { events: mergedLive.events } : {}),
      };
      liveDataRef.current = next;
      if (nextPartial.items !== undefined || mergedLive.items !== liveDataRef.current.items) setItems(next.items);
      if (nextPartial.recipes !== undefined || mergedLive.recipes !== liveDataRef.current.recipes) setRecipes(next.recipes);
      if (nextPartial.facilities !== undefined) setFacilities(next.facilities);
      if (nextPartial.events !== undefined || mergedLive.events !== liveDataRef.current.events) setEvents(next.events);
      if (nextPartial.overlay !== undefined) setOverlay(next.overlay);

      if (persistToIndexedDb) {
        const catalogSig = computeCatalogSignature(next);
        const auditSig = computeAuditSignature(next.overlay);
        void writeBrowserMirror({
          schemaVersion: 1,
          datasetVersion: baseDatasetVersionRef.current || undefined,
          updatedAt: new Date().toISOString(),
          baseCatalogSignature: baseCatalogSigRef.current || catalogSig,
          mirrorCatalogSignature: catalogSig,
          mirrorAuditSignature: auditSig,
          items: next.items,
          recipes: next.recipes,
          facilities: next.facilities,
          events: next.events,
          auditStore: next.overlay,
        }).then((ok) => {
          if (ok) setBrowserMirrorSynced(true);
        });
      }
    },
    [],
  );

  const enqueueServerRequest = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    pendingWritesRef.current += 1;
    setSaving(true);
    setSaveError(null);
    const run = requestQueueRef.current.then(task, task);
    requestQueueRef.current = run.catch(() => undefined);
    return run.finally(() => {
      pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
      if (pendingWritesRef.current === 0) {
        setSaving(false);
      }
    });
  }, []);

  useEffect(() => {
    let active = true;
    type CatalogStatePayload = {
      live: BaselineBundle;
      baseline: BaselineBundle;
      auditStore: AuditOverlayState;
      persistenceInfo?: PersistenceInfo;
    };

    async function fetchCatalogPayload(): Promise<{
      payload: CatalogStatePayload;
      fromStaticSnapshot: boolean;
    }> {
      try {
        const res = await fetch('/api/database/state', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          return {
            payload: await parseApiJson<CatalogStatePayload>(res),
            fromStaticSnapshot: false,
          };
        }
      } catch {
        // Fall back to bundled static snapshot on static hosts (e.g. Vercel)
      }

      try {
        const staticRes = await fetch('/vault-state.json', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (staticRes.ok) {
          return {
            payload: await parseApiJson<CatalogStatePayload>(staticRes),
            fromStaticSnapshot: true,
          };
        }
      } catch {
        // Fall through to embedded virtual module fallback
      }

      const mod = await import('virtual:static-vault-fallback');
      if (mod?.default) {
        return {
          payload: unsealTransportEnvelope<CatalogStatePayload>(mod.default),
          fromStaticSnapshot: true,
        };
      }

      throw new Error('Catalog state unavailable from server and static snapshot.');
    }

    async function load() {
      const mirrorPromise = readBrowserMirror();
      try {
        const { payload, fromStaticSnapshot } = await fetchCatalogPayload();
        const mirror = await mirrorPromise;
        if (!active) return;

        setBaseline(payload.baseline);
        const baseSig = computeCatalogSignature(payload.baseline);
        baseCatalogSigRef.current = baseSig;
        baseDatasetVersionRef.current = payload.baseline.datasetVersion || '';

        const serverItems = payload.live.items || [];
        const serverRecipes = payload.live.recipes || [];
        const serverFacilities = payload.live.facilities || [];
        const serverEvents = payload.live.events || [];
        const serverOverlay: AuditOverlayState = {
          ...emptyAuditStore(),
          ...(payload.auditStore || {}),
        };

        const serverLiveSig = computeCatalogSignature({
          items: serverItems,
          recipes: serverRecipes,
          facilities: serverFacilities,
          events: serverEvents,
        });
        const serverAuditSig = computeAuditSignature(serverOverlay);
        const serverAuditEmpty =
          (serverOverlay.history?.length ?? 0) === 0 &&
          Object.values(serverOverlay.auditMeta || {}).every(
            (m) => Object.keys(m || {}).length === 0,
          );

        const mirrorHasEdits = Boolean(
          mirror &&
            (mirror.mirrorCatalogSignature !== mirror.baseCatalogSignature ||
              (mirror.auditStore?.history?.length ?? 0) > 0 ||
              Object.values(mirror.auditStore?.auditMeta || {}).some(
                (m) => Object.keys(m || {}).length > 0,
              )),
        );

        const mirrorVersionMatches =
          !mirror?.datasetVersion ||
          mirror.datasetVersion === payload.baseline.datasetVersion;

        const serverRevertedToBaseline =
          serverLiveSig === baseSig &&
          serverAuditEmpty &&
          mirrorHasEdits &&
          mirror !== null &&
          mirrorVersionMatches &&
          mirror.baseCatalogSignature === baseSig;

        if (serverRevertedToBaseline && mirror) {
          const restoredOverlay: AuditOverlayState = {
            ...emptyAuditStore(),
            ...(mirror.auditStore || {}),
          };
          syncLiveAndMirror(
            {
              items: mirror.items,
              recipes: mirror.recipes,
              facilities: mirror.facilities,
              events: mirror.events,
              overlay: restoredOverlay,
            },
            false,
          );
          setBrowserMirrorSynced(true);
          setBrowserMirrorRestoredAt(new Date().toISOString());
          setLastSavedAt(restoredOverlay.updatedAt || mirror.updatedAt);

          if (payload.persistenceInfo) {
            setPersistenceInfo(payload.persistenceInfo);
          }

          // Push restored browser edits back into the server JSON files automatically when backend is present
          if (!fromStaticSnapshot) {
            void enqueueServerRequest(async () => {
              try {
                const pushRes = await fetch('/api/database/import', {
                  method: 'POST',
                  cache: 'no-store',
                  credentials: 'same-origin',
                  headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                  },
                  body: JSON.stringify({
                    resolvedSnapshot: {
                      items: mirror.items,
                      recipes: mirror.recipes,
                      facilities: mirror.facilities,
                      events: mirror.events,
                    },
                    auditMeta: restoredOverlay.auditMeta,
                    history: restoredOverlay.history,
                  }),
                });
                if (pushRes.ok) {
                  const pushed = await parseApiJson<{
                    live: BaselineBundle;
                    auditStore: AuditOverlayState;
                  }>(pushRes);
                  if (active) {
                    syncLiveAndMirror({
                      items: pushed.live.items || mirror.items,
                      recipes: pushed.live.recipes || mirror.recipes,
                      facilities: pushed.live.facilities || mirror.facilities,
                      events: pushed.live.events || mirror.events,
                      overlay: {
                        ...emptyAuditStore(),
                        ...(pushed.auditStore || restoredOverlay),
                      },
                    });
                  }
                }
              } catch (syncErr) {
                console.warn('Background server re-sync from browser mirror failed:', syncErr);
              }
            });
          }
        } else {
          const serverAlreadyMatchesMirror = Boolean(
            mirror &&
              serverLiveSig === mirror.mirrorCatalogSignature &&
              serverAuditSig === mirror.mirrorAuditSignature,
          );
          syncLiveAndMirror(
            {
              items: serverItems,
              recipes: serverRecipes,
              facilities: serverFacilities,
              events: serverEvents,
              overlay: serverOverlay,
            },
            !serverAlreadyMatchesMirror,
          );
          if (serverAlreadyMatchesMirror) {
            setBrowserMirrorSynced(true);
          }
          setLastSavedAt(payload.auditStore?.updatedAt || null);
          if (payload.persistenceInfo) {
            setPersistenceInfo(payload.persistenceInfo);
            if (!fromStaticSnapshot && !payload.persistenceInfo.writable) {
              setSaveError('Read-only source filesystem; saved locally in browser IndexedDB.');
            }
          }
        }
      } catch (err) {
        console.error('Failed loading database state from JSON files:', err);
        const mirror = await mirrorPromise;
        if (!active) return;
        if (mirror) {
          baseCatalogSigRef.current = mirror.baseCatalogSignature;
          syncLiveAndMirror(
            {
              items: mirror.items,
              recipes: mirror.recipes,
              facilities: mirror.facilities,
              events: mirror.events,
              overlay: {
                ...emptyAuditStore(),
                ...(mirror.auditStore || {}),
              },
            },
            false,
          );
          setBrowserMirrorSynced(true);
          setBrowserMirrorRestoredAt(new Date().toISOString());
          setSaveError('Servidor indisponível; dados restaurados do espelho do navegador (IndexedDB).');
        } else {
          setSaveError('Unable to reach server JSON store.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [enqueueServerRequest, syncLiveAndMirror]);

  const baselineItemsById = useMemo(
    () => new Map((baseline?.items || []).map((x) => [x.id, x])),
    [baseline],
  );
  const baselineRecipesById = useMemo(
    () => new Map((baseline?.recipes || []).map((x) => [x.id, x])),
    [baseline],
  );
  const baselineFacilitiesById = useMemo(
    () => new Map((baseline?.facilities || []).map((x) => [x.id, x])),
    [baseline],
  );
  const baselineEventsById = useMemo(
    () => new Map((baseline?.events || []).map((x) => [x.id, x])),
    [baseline],
  );

  const itemsById = useMemo(() => new Map(items.map((x) => [x.id, x])), [items]);
  const recipesById = useMemo(() => new Map(recipes.map((x) => [x.id, x])), [recipes]);
  const facilitiesById = useMemo(
    () => new Map(facilities.map((x) => [x.id, x])),
    [facilities],
  );
  const eventsById = useMemo(() => new Map(events.map((x) => [x.id, x])), [events]);

  const recipesByOutputId = useMemo(() => {
    const map = new Map<string, RecipeRecord[]>();
    for (const r of recipes) {
      if (!r.output_item_id) continue;
      const list = map.get(r.output_item_id) || [];
      list.push(r);
      map.set(r.output_item_id, list);
    }
    return map;
  }, [recipes]);

  const recipesByIngredientId = useMemo(() => {
    const map = new Map<string, RecipeRecord[]>();
    for (const r of recipes) {
      if (!Array.isArray(r.ingredients)) continue;
      for (const ing of r.ingredients) {
        if (!ing.item_id) continue;
        const list = map.get(ing.item_id) || [];
        if (!list.some((existing) => existing.id === r.id)) {
          list.push(r);
          map.set(ing.item_id, list);
        }
      }
    }
    return map;
  }, [recipes]);

  const recipesByFacilityId = useMemo(() => {
    const map = new Map<string, RecipeRecord[]>();
    for (const r of recipes) {
      if (!r.facility_id) continue;
      const list = map.get(r.facility_id) || [];
      list.push(r);
      map.set(r.facility_id, list);
    }
    return map;
  }, [recipes]);

  const itemMeta = useMemo(() => {
    const map = new Map<string, RecordAuditMeta>();
    for (const it of items) {
      map.set(
        it.id,
        overlay.auditMeta.item[it.id] || createDefaultAuditMeta(false),
      );
    }
    return map;
  }, [items, overlay.auditMeta.item]);

  const recipeMeta = useMemo(() => {
    const map = new Map<string, RecordAuditMeta>();
    for (const r of recipes) {
      map.set(
        r.id,
        overlay.auditMeta.recipe[r.id] || createDefaultAuditMeta(false),
      );
    }
    return map;
  }, [recipes, overlay.auditMeta.recipe]);

  const facilityMeta = useMemo(() => {
    const map = new Map<string, RecordAuditMeta>();
    for (const f of facilities) {
      map.set(
        f.id,
        overlay.auditMeta.facility[f.id] || createDefaultAuditMeta(false),
      );
    }
    return map;
  }, [facilities, overlay.auditMeta.facility]);

  const eventMeta = useMemo(() => {
    const map = new Map<string, RecordAuditMeta>();
    for (const ev of events) {
      map.set(
        ev.id,
        overlay.auditMeta.event[ev.id] || createDefaultAuditMeta(false),
      );
    }
    return map;
  }, [events, overlay.auditMeta.event]);

  const itemEvals = useMemo(() => {
    const map = new Map<string, EntityAuditEvaluation>();
    for (const it of items) {
      map.set(
        it.id,
        evaluateItem(
          it,
          itemMeta.get(it.id) || createDefaultAuditMeta(),
          recipesByOutputId,
        ),
      );
    }
    return map;
  }, [items, itemMeta, recipesByOutputId]);

  const recipeEvals = useMemo(() => {
    const map = new Map<string, EntityAuditEvaluation>();
    for (const r of recipes) {
      map.set(
        r.id,
        evaluateRecipe(
          r,
          recipeMeta.get(r.id) || createDefaultAuditMeta(),
          itemsById,
          items,
          facilitiesById,
        ),
      );
    }
    return map;
  }, [recipes, recipeMeta, itemsById, items, facilitiesById]);

  const facilityEvals = useMemo(() => {
    const map = new Map<string, EntityAuditEvaluation>();
    for (const f of facilities) {
      map.set(
        f.id,
        evaluateFacility(
          f,
          facilityMeta.get(f.id) || createDefaultAuditMeta(),
          recipesByFacilityId.get(f.id) || [],
        ),
      );
    }
    return map;
  }, [facilities, facilityMeta, recipesByFacilityId]);

  const eventEvals = useMemo(() => {
    const map = new Map<string, EntityAuditEvaluation>();
    for (const ev of events) {
      map.set(
        ev.id,
        evaluateEvent(ev, eventMeta.get(ev.id) || createDefaultAuditMeta()),
      );
    }
    return map;
  }, [events, eventMeta]);

  const metrics = useMemo(() => {
    return computeDashboardMetrics(
      items.map((x) => ({
        eval: itemEvals.get(x.id)!,
        meta: itemMeta.get(x.id)!,
      })),
      recipes.map((x) => ({
        eval: recipeEvals.get(x.id)!,
        meta: recipeMeta.get(x.id)!,
      })),
      facilities.map((x) => ({
        eval: facilityEvals.get(x.id)!,
        meta: facilityMeta.get(x.id)!,
      })),
      events.map((x) => ({
        eval: eventEvals.get(x.id)!,
        meta: eventMeta.get(x.id)!,
      })),
    );
  }, [
    items,
    recipes,
    facilities,
    events,
    itemEvals,
    recipeEvals,
    facilityEvals,
    eventEvals,
    itemMeta,
    recipeMeta,
    facilityMeta,
    eventMeta,
  ]);

  const genericUpdate = useCallback(
    async <T extends { id: string }>(
      entityType: EntityType,
      id: string,
      patch: Partial<T>,
      currentRecord: T | undefined,
      options?: {
        fieldStates?: Record<string, FieldStatus>;
        auditMetaPatch?: Partial<RecordAuditMeta>;
        note?: string;
        changeSource?: HistoryEntry['changeSource'];
      },
    ): Promise<MutationResult> => {
      if (!currentRecord) {
        return { ok: false, error: `Registro "${id}" não encontrado.` };
      }
      const modifiedPatch = extractModifiedPatch(
        currentRecord as Record<string, unknown>,
        patch as Partial<Record<string, unknown>>,
      );
      const merged = mergeRecord(
        currentRecord as Record<string, any>,
        modifiedPatch as Record<string, any>,
      ) as T;
      const diffs = flattenDiffFields(
        currentRecord as Record<string, unknown>,
        merged as Record<string, unknown>,
      );

      if (diffs.length === 0 && !options?.fieldStates && !options?.auditMetaPatch) {
        return { ok: true };
      }

      const replaceRecordInState = (nextRec: T, persistMirror = false) => {
        if (entityType === 'item') {
          const next = liveDataRef.current.items.map((x) =>
            x.id === id ? (nextRec as unknown as ItemRecord) : x,
          );
          syncLiveAndMirror({ items: next }, persistMirror);
        } else if (entityType === 'recipe') {
          const next = liveDataRef.current.recipes.map((x) =>
            x.id === id ? (nextRec as unknown as RecipeRecord) : x,
          );
          syncLiveAndMirror({ recipes: next }, persistMirror);
        } else if (entityType === 'facility') {
          const next = liveDataRef.current.facilities.map((x) =>
            x.id === id ? (nextRec as unknown as FacilityRecord) : x,
          );
          syncLiveAndMirror({ facilities: next }, persistMirror);
        } else if (entityType === 'event') {
          const next = liveDataRef.current.events.map((x) =>
            x.id === id ? (nextRec as unknown as EventRecord) : x,
          );
          syncLiveAndMirror({ events: next }, persistMirror);
        }
      };

      // Optimistic update while server write is queued
      replaceRecordInState(merged, false);

      return enqueueServerRequest(async () => {
        try {
          const res = await fetch(
            `/api/database/${entityType}/${encodeURIComponent(id)}/update`,
            {
              method: 'POST',
              cache: 'no-store',
              credentials: 'same-origin',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                patch: modifiedPatch,
                note: options?.note,
                changeSource: options?.changeSource || 'manual_audit',
                fieldStates: options?.fieldStates,
                auditMetaPatch: options?.auditMetaPatch,
              }),
            },
          );
          const json = await parseApiJson<{
            ok?: boolean;
            readOnly?: boolean;
            filename?: string;
            generatedFileContent?: string;
            sourceFile?: string;
            record?: T;
            auditStore?: AuditOverlayState;
            error?: string;
          }>(res);

          if (!res.ok || !json.ok) {
            if (json.readOnly) {
              if (json.filename && json.generatedFileContent) {
                setPendingFallbackFile({
                  filename: json.filename,
                  content: json.generatedFileContent,
                });
              }
              // Keep validated edit saved in browser IndexedDB mirror on read-only hosts
              replaceRecordInState(merged, true);
              setLastSavedAt(new Date().toISOString());
              return { ok: true, readOnly: true, sourceFile: json.filename };
            }
            const errMsg = json.error || `HTTP ${res.status}`;
            replaceRecordInState(currentRecord, false);
            setSaveError(errMsg);
            return { ok: false, error: errMsg };
          }

          const nextOverlay = json.auditStore
            ? {
                ...emptyAuditStore(),
                ...json.auditStore,
              }
            : undefined;
          if (nextOverlay) {
            syncLiveAndMirror({ overlay: nextOverlay }, false);
            setLastSavedAt(json.auditStore?.updatedAt || new Date().toISOString());
          }
          replaceRecordInState(json.record || merged, true);
          const srcFile = json.sourceFile || persistenceInfo.files[entityType];
          setLastSavedFile(srcFile);
          setPendingFallbackFile(null);
          return { ok: true, sourceFile: srcFile };
        } catch (err) {
          console.warn(
            `Server write unavailable for ${entityType} "${id}"; saving locally in IndexedDB mirror:`,
            err,
          );
          replaceRecordInState(merged, true);
          setLastSavedAt(new Date().toISOString());
          return { ok: true, readOnly: true, sourceFile: persistenceInfo.files[entityType] };
        }
      });
    },
    [enqueueServerRequest, persistenceInfo.files, syncLiveAndMirror],
  );

  const updateItem = useCallback(
    (
      id: string,
      patch: Partial<ItemRecord>,
      options?: Parameters<ResolvedDatabase['updateItem']>[2],
    ) => genericUpdate('item', id, patch, itemsById.get(id), options),
    [genericUpdate, itemsById],
  );

  const updateRecipe = useCallback(
    (
      id: string,
      patch: Partial<RecipeRecord>,
      options?: Parameters<ResolvedDatabase['updateRecipe']>[2],
    ) => genericUpdate('recipe', id, patch, recipesById.get(id), options),
    [genericUpdate, recipesById],
  );

  const updateFacility = useCallback(
    (
      id: string,
      patch: Partial<FacilityRecord>,
      options?: Parameters<ResolvedDatabase['updateFacility']>[2],
    ) => genericUpdate('facility', id, patch, facilitiesById.get(id), options),
    [genericUpdate, facilitiesById],
  );

  const updateEvent = useCallback(
    (
      id: string,
      patch: Partial<EventRecord>,
      options?: Parameters<ResolvedDatabase['updateEvent']>[2],
    ) => genericUpdate('event', id, patch, eventsById.get(id), options),
    [genericUpdate, eventsById],
  );

  const genericCreate = useCallback(
    async <T extends { id: string }>(
      entityType: EntityType,
      record: T,
      note: string,
    ): Promise<MutationResult> => {
      const appendRecord = (persistMirror: boolean) => {
        if (entityType === 'item') {
          syncLiveAndMirror(
            { items: [...liveDataRef.current.items, record as unknown as ItemRecord] },
            persistMirror,
          );
        } else if (entityType === 'recipe') {
          syncLiveAndMirror(
            { recipes: [...liveDataRef.current.recipes, record as unknown as RecipeRecord] },
            persistMirror,
          );
        } else if (entityType === 'facility') {
          syncLiveAndMirror(
            { facilities: [...liveDataRef.current.facilities, record as unknown as FacilityRecord] },
            persistMirror,
          );
        } else if (entityType === 'event') {
          syncLiveAndMirror(
            { events: [...liveDataRef.current.events, record as unknown as EventRecord] },
            persistMirror,
          );
        }
      };

      appendRecord(false);

      const rollbackCreate = () => {
        if (entityType === 'item') {
          syncLiveAndMirror(
            { items: liveDataRef.current.items.filter((x) => x.id !== record.id) },
            false,
          );
        } else if (entityType === 'recipe') {
          syncLiveAndMirror(
            { recipes: liveDataRef.current.recipes.filter((x) => x.id !== record.id) },
            false,
          );
        } else if (entityType === 'facility') {
          syncLiveAndMirror(
            { facilities: liveDataRef.current.facilities.filter((x) => x.id !== record.id) },
            false,
          );
        } else if (entityType === 'event') {
          syncLiveAndMirror(
            { events: liveDataRef.current.events.filter((x) => x.id !== record.id) },
            false,
          );
        }
      };

      return enqueueServerRequest(async () => {
        try {
          const res = await fetch(`/api/database/${entityType}`, {
            method: 'POST',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ record, note }),
          });
          const json = await parseApiJson<{
            ok?: boolean;
            readOnly?: boolean;
            filename?: string;
            generatedFileContent?: string;
            sourceFile?: string;
            auditStore?: AuditOverlayState;
            error?: string;
          }>(res);
          if (!res.ok || !json.ok) {
            if (json.readOnly) {
              if (json.filename && json.generatedFileContent) {
                setPendingFallbackFile({
                  filename: json.filename,
                  content: json.generatedFileContent,
                });
              }
              syncLiveAndMirror({}, true);
              setLastSavedAt(new Date().toISOString());
              return { ok: true, readOnly: true, sourceFile: json.filename };
            }
            const errMsg = json.error || `HTTP ${res.status}`;
            rollbackCreate();
            setSaveError(errMsg);
            return { ok: false, error: errMsg };
          }
          if (json.auditStore) {
            syncLiveAndMirror(
              {
                overlay: {
                  ...emptyAuditStore(),
                  ...json.auditStore,
                },
              },
              true,
            );
            setLastSavedAt(json.auditStore.updatedAt || new Date().toISOString());
          } else {
            syncLiveAndMirror({}, true);
          }
          const srcFile = json.sourceFile || persistenceInfo.files[entityType];
          setLastSavedFile(srcFile);
          setPendingFallbackFile(null);
          return { ok: true, sourceFile: srcFile };
        } catch (err) {
          console.warn(`Server write unavailable for ${entityType}; saving locally in IndexedDB mirror:`, err);
          syncLiveAndMirror({}, true);
          setLastSavedAt(new Date().toISOString());
          return { ok: true, readOnly: true, sourceFile: persistenceInfo.files[entityType] };
        }
      });
    },
    [enqueueServerRequest, persistenceInfo.files, syncLiveAndMirror],
  );

  const createItem = useCallback(
    (record: ItemRecord, note = 'Created during Database Review') =>
      genericCreate('item', record, note),
    [genericCreate],
  );

  const createRecipe = useCallback(
    (record: RecipeRecord, note = 'Created during Database Review') =>
      genericCreate('recipe', record, note),
    [genericCreate],
  );

  const createFacility = useCallback(
    (record: FacilityRecord, note = 'Created during Database Review') =>
      genericCreate('facility', record, note),
    [genericCreate],
  );

  const createEvent = useCallback(
    (record: EventRecord, note = 'Created during Database Review') =>
      genericCreate('event', record, note),
    [genericCreate],
  );

  const persistAuditMetaUpdate = useCallback(
    (updater: (prev: AuditOverlayState) => AuditOverlayState) => {
      const next = updater(liveDataRef.current.overlay);
      syncLiveAndMirror({ overlay: next }, true);
      void enqueueServerRequest(async () => {
        try {
          const res = await fetch('/api/database/audit-meta', {
            method: 'PUT',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              auditMeta: next.auditMeta,
              history: next.history,
            }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await parseApiJson<{ auditStore: AuditOverlayState }>(res);
          if (json.auditStore) {
            syncLiveAndMirror(
              {
                overlay: {
                  ...emptyAuditStore(),
                  ...json.auditStore,
                },
              },
              true,
            );
            setLastSavedAt(json.auditStore.updatedAt || new Date().toISOString());
          }
        } catch (err) {
          console.error('Failed persisting audit metadata:', err);
          setSaveError(
            err instanceof Error ? err.message : 'Failed persisting audit metadata.',
          );
        }
      });
    },
    [enqueueServerRequest, syncLiveAndMirror],
  );

  const setFieldStatus = useCallback(
    (entityType: EntityType, id: string, field: string, status: FieldStatus) => {
      const now = new Date().toISOString();
      persistAuditMetaUpdate((prev) => {
        const currentMeta =
          prev.auditMeta[entityType][id] || createDefaultAuditMeta(false);
        return {
          ...prev,
          auditMeta: {
            ...prev.auditMeta,
            [entityType]: {
              ...prev.auditMeta[entityType],
              [id]: {
                ...currentMeta,
                reviewedAt: now,
                fieldStates: {
                  ...currentMeta.fieldStates,
                  [field]: status,
                },
              },
            },
          },
        };
      });
    },
    [persistAuditMetaUpdate],
  );

  const setRecordAuditStatus = useCallback(
    (entityType: EntityType, id: string, status: AuditStatus, note = '') => {
      const now = new Date().toISOString();
      persistAuditMetaUpdate((prev) => {
        const currentMeta =
          prev.auditMeta[entityType][id] || createDefaultAuditMeta(false);
        const prevStatus = currentMeta.auditStatus;
        const entry: HistoryEntry = {
          id: `hist_${Date.now()}_status_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: now,
          entityType,
          entityId: id,
          entityName: id,
          field: 'auditStatus',
          previousValue: prevStatus,
          newValue: status,
          changeSource: 'manual_audit',
          note: note || `Audit status changed to ${status}`,
        };
        return {
          ...prev,
          auditMeta: {
            ...prev.auditMeta,
            [entityType]: {
              ...prev.auditMeta[entityType],
              [id]: {
                ...currentMeta,
                auditStatus: status,
                reviewedAt: now,
              },
            },
          },
          history: prevStatus === status ? prev.history : [entry, ...prev.history],
        };
      });
    },
    [persistAuditMetaUpdate],
  );

  const toggleFavorite = useCallback(
    (entityType: EntityType, id: string) => {
      persistAuditMetaUpdate((prev) => {
        const currentMeta =
          prev.auditMeta[entityType][id] || createDefaultAuditMeta(false);
        return {
          ...prev,
          auditMeta: {
            ...prev.auditMeta,
            [entityType]: {
              ...prev.auditMeta[entityType],
              [id]: {
                ...currentMeta,
                isFavorite: !currentMeta.isFavorite,
              },
            },
          },
        };
      });
    },
    [persistAuditMetaUpdate],
  );

  const restoreHistoryEntry = useCallback(
    (entryId: string) => {
      const entry = overlay.history.find((h) => h.id === entryId);
      if (!entry) return;
      if (entry.field === 'auditStatus') {
        setRecordAuditStatus(
          entry.entityType,
          entry.entityId,
          (entry.previousValue as AuditStatus) || 'unreviewed',
          `Restored status from history (${entry.timestamp})`,
        );
        return;
      }
      if (entry.field === 'record') return;

      const currentObj =
        entry.entityType === 'item'
          ? itemsById.get(entry.entityId)
          : entry.entityType === 'recipe'
            ? recipesById.get(entry.entityId)
            : entry.entityType === 'facility'
              ? facilitiesById.get(entry.entityId)
              : eventsById.get(entry.entityId);

      if (!currentObj) return;
      const currentVal = getNestedValue(
        currentObj as unknown as Record<string, unknown>,
        entry.field,
      );
      if (deepEqual(currentVal, entry.previousValue)) return;

      const patched = applyNestedPatch(
        currentObj as unknown as Record<string, unknown>,
        entry.field,
        entry.previousValue,
      );
      const rootKey = entry.field.split('.')[0];
      const patchSlice = { [rootKey]: patched[rootKey] };

      const opts = {
        note: `Restored "${entry.field}" to previous value from ${entry.timestamp}`,
        changeSource: 'restore_version' as const,
      };
      if (entry.entityType === 'item') {
        updateItem(entry.entityId, patchSlice as Partial<ItemRecord>, opts);
      } else if (entry.entityType === 'recipe') {
        updateRecipe(entry.entityId, patchSlice as Partial<RecipeRecord>, opts);
      } else if (entry.entityType === 'facility') {
        updateFacility(entry.entityId, patchSlice as Partial<FacilityRecord>, opts);
      } else if (entry.entityType === 'event') {
        updateEvent(entry.entityId, patchSlice as Partial<EventRecord>, opts);
      }
    },
    [
      overlay.history,
      itemsById,
      recipesById,
      facilitiesById,
      eventsById,
      setRecordAuditStatus,
      updateItem,
      updateRecipe,
      updateFacility,
      updateEvent,
    ],
  );

  const resetToBaseline = useCallback(async () => {
    await enqueueServerRequest(async () => {
      const res = await fetch('/api/database/reset', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await parseApiJson<{
        live: BaselineBundle;
        baseline: BaselineBundle;
        auditStore: AuditOverlayState;
      }>(res);
      baseCatalogSigRef.current = computeCatalogSignature(json.baseline);
      syncLiveAndMirror(
        {
          items: json.live.items || [],
          recipes: json.live.recipes || [],
          facilities: json.live.facilities || [],
          events: json.live.events || [],
          overlay: {
            ...emptyAuditStore(),
            ...(json.auditStore || {}),
          },
        },
        false,
      );
      setBaseline(json.baseline);
      await clearBrowserMirror();
      setBrowserMirrorSynced(false);
      setBrowserMirrorRestoredAt(null);
      setPendingFallbackFile(null);
      setLastSavedAt(json.auditStore?.updatedAt || new Date().toISOString());
    });
  }, [enqueueServerRequest, syncLiveAndMirror]);

  const exportSourceJsonFile = useCallback(
    (entityType: EntityType) => {
      const records =
        entityType === 'item'
          ? items
          : entityType === 'recipe'
            ? recipes
            : entityType === 'facility'
              ? facilities
              : events;
      const entityName =
        entityType === 'item'
          ? 'items'
          : entityType === 'recipe'
            ? 'recipes'
            : entityType === 'facility'
              ? 'facilities'
              : 'events';
      return `${JSON.stringify(
        {
          project: 'HOMELAND FORGE',
          dataset_version: baseline?.datasetVersion || '1.5.1',
          entity: entityName,
          count: records.length,
          records,
        },
        null,
        2,
      )}\n`;
    },
    [items, recipes, facilities, events, baseline],
  );

  const exportAuditBundle = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        baselineVersion: baseline?.datasetVersion || '1.5.1',
        auditOverlay: overlay,
        resolvedSnapshot: {
          items,
          recipes,
          facilities,
          events,
        },
      },
      null,
      2,
    );
  }, [baseline, overlay, items, recipes, facilities, events]);

  const importAuditBundle = useCallback(
    async (jsonText: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const parsed = JSON.parse(jsonText) as {
          resolvedSnapshot?: {
            items?: ItemRecord[];
            recipes?: RecipeRecord[];
            facilities?: FacilityRecord[];
            events?: EventRecord[];
          };
          entity?: string;
          records?: unknown[];
          auditOverlay?: { auditMeta?: AuditOverlayState['auditMeta']; history?: HistoryEntry[] };
          auditMeta?: AuditOverlayState['auditMeta'];
          history?: HistoryEntry[];
        };

        let snap = parsed.resolvedSnapshot;
        if (!snap && parsed.entity && Array.isArray(parsed.records)) {
          if (parsed.entity === 'items') snap = { items: parsed.records as ItemRecord[] };
          else if (parsed.entity === 'recipes') snap = { recipes: parsed.records as RecipeRecord[] };
          else if (parsed.entity === 'facilities') snap = { facilities: parsed.records as FacilityRecord[] };
          else if (parsed.entity === 'events') snap = { events: parsed.records as EventRecord[] };
        }

        if (!snap || typeof snap !== 'object') {
          return {
            ok: false,
            error: 'Formato inválido (esperado resolvedSnapshot ou arquivo items/recipes/facilities/events JSON).',
          };
        }
        const auditMeta = parsed.auditOverlay?.auditMeta || parsed.auditMeta;
        const history = parsed.auditOverlay?.history || parsed.history;

        return await enqueueServerRequest(async () => {
          try {
            const res = await fetch('/api/database/import', {
              method: 'POST',
              cache: 'no-store',
              credentials: 'same-origin',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                resolvedSnapshot: snap,
                auditMeta,
                history,
              }),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await parseApiJson<{
              live: BaselineBundle;
              auditStore: AuditOverlayState;
            }>(res);
            syncLiveAndMirror(
              {
                items: json.live.items || liveDataRef.current.items,
                recipes: json.live.recipes || liveDataRef.current.recipes,
                facilities: json.live.facilities || liveDataRef.current.facilities,
                events: json.live.events || liveDataRef.current.events,
                overlay: {
                  ...emptyAuditStore(),
                  ...(json.auditStore || {}),
                },
              },
              true,
            );
            setLastSavedAt(json.auditStore?.updatedAt || new Date().toISOString());
            return { ok: true };
          } catch (netErr) {
            // Even if server fails/readOnly, still restore in browser mirror
            syncLiveAndMirror(
              {
                items: snap?.items || liveDataRef.current.items,
                recipes: snap?.recipes || liveDataRef.current.recipes,
                facilities: snap?.facilities || liveDataRef.current.facilities,
                events: snap?.events || liveDataRef.current.events,
                overlay: auditMeta || history
                  ? {
                      ...liveDataRef.current.overlay,
                      ...(auditMeta ? { auditMeta } : {}),
                      ...(Array.isArray(history) ? { history } : {}),
                    }
                  : liveDataRef.current.overlay,
              },
              true,
            );
            return {
              ok: true,
              error: netErr instanceof Error ? netErr.message : undefined,
            };
          }
        });
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to parse JSON',
        };
      }
    },
    [enqueueServerRequest, syncLiveAndMirror],
  );

  const verifyAndSyncCodePersistence = useCallback(async (): Promise<CodeVerificationReport> => {
    const buildSummaryFromLive = (
      liveBundle: BaselineBundle,
      audit: AuditOverlayState,
    ) => {
      const itemsByIdMap = new Map((liveBundle.items || []).map((x) => [x.id, x]));
      const customCreatedItems = (liveBundle.items || [])
        .filter((it) => {
          const srcName =
            it.source && typeof it.source === 'object' && !Array.isArray(it.source)
              ? String((it.source as { name?: unknown }).name ?? '')
              : '';
          const meta = audit.auditMeta?.item?.[it.id];
          return (
            it.verification_status === 'created_by_user_unverified' ||
            srcName === 'Catalog creator' ||
            Boolean(meta?.createdInAudit)
          );
        })
        .map((it) => ({
          id: it.id,
          namePt: it.name?.['pt-BR']?.trim() || it.name?.en || it.id,
          nameEn: it.name?.en || it.id,
        }));

      const customCreatedRecipes = (liveBundle.recipes || [])
        .filter((rec) => {
          const srcName =
            rec.source && typeof rec.source === 'object' && !Array.isArray(rec.source)
              ? String((rec.source as { name?: unknown }).name ?? '')
              : '';
          const meta = audit.auditMeta?.recipe?.[rec.id];
          return (
            rec.verification_status === 'created_by_user_unverified' ||
            srcName === 'Catalog creator' ||
            Boolean(meta?.createdInAudit)
          );
        })
        .map((rec) => {
          const outIt = itemsByIdMap.get(rec.output_item_id);
          return {
            id: rec.id,
            outputItemId: rec.output_item_id,
            namePt:
              rec.name?.['pt-BR']?.trim() ||
              rec.name?.en?.trim() ||
              outIt?.name?.['pt-BR']?.trim() ||
              outIt?.name?.en ||
              rec.output_item_id,
            nameEn:
              rec.name?.en?.trim() ||
              outIt?.name?.en ||
              rec.output_item_id,
            facilityId: rec.facility_id ?? '',
          };
        });

      const editedRecipesCount = (liveBundle.recipes || []).filter((rec) => {
        const srcName =
          rec.source && typeof rec.source === 'object' && !Array.isArray(rec.source)
            ? String((rec.source as { name?: unknown }).name ?? '')
            : '';
        const meta = audit.auditMeta?.recipe?.[rec.id];
        return (
          srcName === 'Catalog editor' ||
          rec.verification_status === 'edited_in_catalog' ||
          Boolean(meta?.modifiedInAudit && !meta?.createdInAudit)
        );
      }).length;

      return { customCreatedItems, customCreatedRecipes, editedRecipesCount };
    };

    const clientSnapshot = {
      items: liveDataRef.current.items,
      recipes: liveDataRef.current.recipes,
      facilities: liveDataRef.current.facilities,
      events: liveDataRef.current.events,
    };
    const clientAudit = liveDataRef.current.overlay;
    const clientSig = computeCatalogSignature(clientSnapshot);

    try {
      const fetchDiskVerify = async () => {
        const res = await fetch('/api/database/verify-sync', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return parseApiJson<{
          ok: boolean;
          writable: boolean;
          vaultFilesPresent: boolean;
          environment: 'development' | 'production';
          checkedAt: string;
          live: BaselineBundle;
          auditStore: AuditOverlayState;
        }>(res);
      };

      let disk = await enqueueServerRequest(fetchDiskVerify);
      const diskSigInitial = computeCatalogSignature(disk.live);
      let syncedNow = false;

      if (diskSigInitial !== clientSig) {
        if (disk.writable) {
          const pushResult = await enqueueServerRequest(async () => {
            const pushRes = await fetch('/api/database/import', {
              method: 'POST',
              cache: 'no-store',
              credentials: 'same-origin',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                resolvedSnapshot: clientSnapshot,
                auditMeta: clientAudit.auditMeta,
                history: clientAudit.history,
              }),
            });
            if (!pushRes.ok) {
              const errJson = await parseApiJson<{ readOnly?: boolean; error?: string }>(
                pushRes,
              ).catch(() => ({} as { readOnly?: boolean; error?: string }));
              return { ok: false, readOnly: Boolean(errJson.readOnly), error: errJson.error };
            }
            return { ok: true, readOnly: false };
          });

          if (pushResult.ok) {
            syncedNow = true;
            disk = await enqueueServerRequest(fetchDiskVerify);
          } else {
            const summary = buildSummaryFromLive(
              { ...disk.live, ...clientSnapshot },
              clientAudit,
            );
            return {
              status: 'browser_only',
              syncedNow: false,
              writable: false,
              vaultFilesPresent: disk.vaultFilesPresent,
              environment: disk.environment,
              checkedAt: new Date().toISOString(),
              diskCounts: {
                items: disk.live.items?.length ?? 0,
                recipes: disk.live.recipes?.length ?? 0,
              },
              clientCounts: {
                items: clientSnapshot.items.length,
                recipes: clientSnapshot.recipes.length,
              },
              ...summary,
              error: pushResult.error,
            };
          }
        } else {
          const summary = buildSummaryFromLive(
            { ...disk.live, ...clientSnapshot },
            clientAudit,
          );
          return {
            status: 'browser_only',
            syncedNow: false,
            writable: false,
            vaultFilesPresent: disk.vaultFilesPresent,
            environment: disk.environment,
            checkedAt: disk.checkedAt || new Date().toISOString(),
            diskCounts: {
              items: disk.live.items?.length ?? 0,
              recipes: disk.live.recipes?.length ?? 0,
            },
            clientCounts: {
              items: clientSnapshot.items.length,
              recipes: clientSnapshot.recipes.length,
            },
            ...summary,
          };
        }
      }

      const finalDiskSig = computeCatalogSignature(disk.live);
      const exactMatch = finalDiskSig === clientSig;
      if (exactMatch) {
        syncLiveAndMirror(
          {
            items: disk.live.items || clientSnapshot.items,
            recipes: disk.live.recipes || clientSnapshot.recipes,
            facilities: disk.live.facilities || clientSnapshot.facilities,
            events: disk.live.events || clientSnapshot.events,
            overlay: {
              ...emptyAuditStore(),
              ...(disk.auditStore || {}),
            },
          },
          true,
        );
        setLastSavedAt(disk.auditStore?.updatedAt || disk.checkedAt);
      }

      const summary = buildSummaryFromLive(disk.live, {
        ...emptyAuditStore(),
        ...(disk.auditStore || {}),
      });

      return {
        status: exactMatch && disk.vaultFilesPresent ? 'certified' : 'browser_only',
        syncedNow,
        writable: disk.writable,
        vaultFilesPresent: disk.vaultFilesPresent,
        environment: disk.environment,
        checkedAt: disk.checkedAt || new Date().toISOString(),
        diskCounts: {
          items: disk.live.items?.length ?? 0,
          recipes: disk.live.recipes?.length ?? 0,
        },
        clientCounts: {
          items: clientSnapshot.items.length,
          recipes: clientSnapshot.recipes.length,
        },
        ...summary,
      };
    } catch (err) {
      const summary = buildSummaryFromLive(
        {
          datasetVersion: baseline?.datasetVersion || '1.5.1',
          generatedDate: baseline?.generatedDate || '',
          manifest: baseline?.manifest || {},
          ...clientSnapshot,
        },
        clientAudit,
      );
      return {
        status: 'error',
        syncedNow: false,
        writable: false,
        vaultFilesPresent: false,
        environment: persistenceInfo.environment,
        checkedAt: new Date().toISOString(),
        diskCounts: { items: 0, recipes: 0 },
        clientCounts: {
          items: clientSnapshot.items.length,
          recipes: clientSnapshot.recipes.length,
        },
        ...summary,
        error: err instanceof Error ? err.message : 'Unable to reach server verification endpoint.',
      };
    }
  }, [baseline, enqueueServerRequest, persistenceInfo.environment, syncLiveAndMirror]);

  const value = useMemo<ResolvedDatabase>(
    () => ({
      loading,
      saving,
      saveError,
      lastSavedAt,
      lastSavedFile,
      persistenceInfo,
      pendingFallbackFile,
      browserMirrorSynced,
      browserMirrorRestoredAt,
      baseline,
      overlay,
      items,
      recipes,
      facilities,
      events,
      itemsById,
      recipesById,
      facilitiesById,
      eventsById,
      baselineItemsById,
      baselineRecipesById,
      baselineFacilitiesById,
      baselineEventsById,
      recipesByOutputId,
      recipesByIngredientId,
      recipesByFacilityId,
      itemMeta,
      recipeMeta,
      facilityMeta,
      eventMeta,
      itemEvals,
      recipeEvals,
      facilityEvals,
      eventEvals,
      metrics,
      updateItem,
      updateRecipe,
      updateFacility,
      updateEvent,
      createItem,
      createRecipe,
      createFacility,
      createEvent,
      setFieldStatus,
      setRecordAuditStatus,
      toggleFavorite,
      restoreHistoryEntry,
      resetToBaseline,
      exportAuditBundle,
      exportSourceJsonFile,
      importAuditBundle,
      verifyAndSyncCodePersistence,
    }),
    [
      loading,
      saving,
      saveError,
      lastSavedAt,
      lastSavedFile,
      persistenceInfo,
      pendingFallbackFile,
      browserMirrorSynced,
      browserMirrorRestoredAt,
      baseline,
      overlay,
      items,
      recipes,
      facilities,
      events,
      itemsById,
      recipesById,
      facilitiesById,
      eventsById,
      baselineItemsById,
      baselineRecipesById,
      baselineFacilitiesById,
      baselineEventsById,
      recipesByOutputId,
      recipesByIngredientId,
      recipesByFacilityId,
      itemMeta,
      recipeMeta,
      facilityMeta,
      eventMeta,
      itemEvals,
      recipeEvals,
      facilityEvals,
      eventEvals,
      metrics,
      updateItem,
      updateRecipe,
      updateFacility,
      updateEvent,
      createItem,
      createRecipe,
      createFacility,
      createEvent,
      setFieldStatus,
      setRecordAuditStatus,
      toggleFavorite,
      restoreHistoryEntry,
      resetToBaseline,
      exportAuditBundle,
      exportSourceJsonFile,
      importAuditBundle,
      verifyAndSyncCodePersistence,
    ],
  );

  return (
    <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>
  );
}

export function useDatabase(): ResolvedDatabase {
  const ctx = useContext(DatabaseContext);
  if (!ctx) {
    throw new Error('useDatabase must be used inside DatabaseProvider');
  }
  return ctx;
}
