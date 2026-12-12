import type { ResolvedDatabase } from '../../db/databaseStore';
import type {
  EventRecord,
  FacilityRecord,
  ItemRecord,
  RecipeRecord,
  RecordAuditMeta,
} from '../../db/types';
import { FACILITIES } from '../../optimizer/facilityConfig';
import { buildLearnedFacilityUnlocks, normalizeFacilitySlug } from './catalogData';

export interface CustomCatalogExportPayload {
  format: 'homeland_forge_custom_catalog_v1';
  exportedAt: string;
  counts: {
    createdItems: number;
    editedItems: number;
    createdRecipes: number;
    editedRecipes: number;
    createdFacilities: number;
    editedFacilities: number;
    createdEvents: number;
    editedEvents: number;
  };
  learnedFacilityUnlocks: Record<string, Record<number, number>>;
  createdItems: ItemRecord[];
  editedItems: Array<{
    id: string;
    record: ItemRecord;
    patch: Partial<ItemRecord> | null;
  }>;
  createdRecipes: RecipeRecord[];
  editedRecipes: Array<{
    id: string;
    record: RecipeRecord;
    patch: Partial<RecipeRecord> | null;
  }>;
  createdFacilities: FacilityRecord[];
  editedFacilities: Array<{
    id: string;
    record: FacilityRecord;
    patch: Partial<FacilityRecord> | null;
  }>;
  createdEvents: EventRecord[];
  editedEvents: Array<{
    id: string;
    record: EventRecord;
    patch: Partial<EventRecord> | null;
  }>;
  auditMeta: {
    item: Record<string, RecordAuditMeta>;
    recipe: Record<string, RecordAuditMeta>;
    facility: Record<string, RecordAuditMeta>;
    event: Record<string, RecordAuditMeta>;
  };
}

export interface CustomCatalogExportResult {
  payload: CustomCatalogExportPayload;
  jsonText: string;
  totalChanges: number;
  learnedUnlockCount: number;
}

function getSourceName(rec: { source?: unknown }): string {
  return rec.source && typeof rec.source === 'object' && !Array.isArray(rec.source)
    ? String((rec.source as { name?: unknown }).name ?? '')
    : '';
}

function isUserCreatedRecord(
  id: string,
  rec: { verification_status?: string | null; data_status?: string | null; source?: unknown },
  baselineHas: boolean,
  overlayCreatedIds: Set<string>,
  meta?: RecordAuditMeta,
): boolean {
  const src = getSourceName(rec);
  return (
    !baselineHas ||
    overlayCreatedIds.has(id) ||
    rec.verification_status === 'created_by_user_unverified' ||
    src === 'Catalog creator' ||
    src === 'Manual Database Review entry' ||
    Boolean(meta?.createdInAudit)
  );
}

function isUserEditedRecord(
  id: string,
  rec: { verification_status?: string | null; data_status?: string | null; source?: unknown },
  hasOverlayPatch: boolean,
  meta?: RecordAuditMeta,
): boolean {
  const src = getSourceName(rec);
  return (
    hasOverlayPatch ||
    src === 'Catalog editor' ||
    rec.verification_status === 'edited_in_catalog' ||
    rec.data_status === 'modified_in_audit' ||
    Boolean(meta?.modifiedInAudit)
  );
}

export function buildCustomCatalogExport(db: ResolvedDatabase): CustomCatalogExportResult {
  const { overlay } = db;

  const createdItemIdSet = new Set((overlay.createdItems || []).map((x) => x.id));
  const createdRecipeIdSet = new Set((overlay.createdRecipes || []).map((x) => x.id));
  const createdFacilityIdSet = new Set((overlay.createdFacilities || []).map((x) => x.id));
  const createdEventIdSet = new Set((overlay.createdEvents || []).map((x) => x.id));

  const createdItems: ItemRecord[] = [];
  const editedItems: CustomCatalogExportPayload['editedItems'] = [];
  const seenItems = new Set<string>();

  for (const it of db.items) {
    if (seenItems.has(it.id)) continue;
    const meta = db.itemMeta.get(it.id);
    if (
      isUserCreatedRecord(
        it.id,
        it,
        db.baselineItemsById.has(it.id),
        createdItemIdSet,
        meta,
      )
    ) {
      seenItems.add(it.id);
      createdItems.push(it);
    } else if (
      isUserEditedRecord(
        it.id,
        it,
        Boolean(overlay.itemsOverlay?.[it.id]),
        meta,
      )
    ) {
      seenItems.add(it.id);
      editedItems.push({
        id: it.id,
        record: it,
        patch: overlay.itemsOverlay?.[it.id] ?? null,
      });
    }
  }

  const createdRecipes: RecipeRecord[] = [];
  const editedRecipes: CustomCatalogExportPayload['editedRecipes'] = [];
  const seenRecipes = new Set<string>();

  for (const rec of db.recipes) {
    if (seenRecipes.has(rec.id)) continue;
    const meta = db.recipeMeta.get(rec.id);
    if (
      isUserCreatedRecord(
        rec.id,
        rec,
        db.baselineRecipesById.has(rec.id),
        createdRecipeIdSet,
        meta,
      )
    ) {
      seenRecipes.add(rec.id);
      createdRecipes.push(rec);
    } else if (
      isUserEditedRecord(
        rec.id,
        rec,
        Boolean(overlay.recipesOverlay?.[rec.id]),
        meta,
      )
    ) {
      seenRecipes.add(rec.id);
      editedRecipes.push({
        id: rec.id,
        record: rec,
        patch: overlay.recipesOverlay?.[rec.id] ?? null,
      });
    }
  }

  const createdFacilities: FacilityRecord[] = [];
  const editedFacilities: CustomCatalogExportPayload['editedFacilities'] = [];
  const seenFacilities = new Set<string>();

  for (const fac of db.facilities) {
    if (seenFacilities.has(fac.id)) continue;
    const meta = db.facilityMeta.get(fac.id);
    if (
      isUserCreatedRecord(
        fac.id,
        fac,
        db.baselineFacilitiesById.has(fac.id),
        createdFacilityIdSet,
        meta,
      )
    ) {
      seenFacilities.add(fac.id);
      createdFacilities.push(fac);
    } else if (
      isUserEditedRecord(
        fac.id,
        fac,
        Boolean(overlay.facilitiesOverlay?.[fac.id]),
        meta,
      )
    ) {
      seenFacilities.add(fac.id);
      editedFacilities.push({
        id: fac.id,
        record: fac,
        patch: overlay.facilitiesOverlay?.[fac.id] ?? null,
      });
    }
  }

  const createdEvents: EventRecord[] = [];
  const editedEvents: CustomCatalogExportPayload['editedEvents'] = [];
  const seenEvents = new Set<string>();

  for (const ev of db.events) {
    if (seenEvents.has(ev.id)) continue;
    const meta = db.eventMeta.get(ev.id);
    if (
      isUserCreatedRecord(
        ev.id,
        ev,
        db.baselineEventsById.has(ev.id),
        createdEventIdSet,
        meta,
      )
    ) {
      seenEvents.add(ev.id);
      createdEvents.push(ev);
    } else if (
      isUserEditedRecord(
        ev.id,
        ev,
        Boolean(overlay.eventsOverlay?.[ev.id]),
        meta,
      )
    ) {
      seenEvents.add(ev.id);
      editedEvents.push({
        id: ev.id,
        record: ev,
        patch: overlay.eventsOverlay?.[ev.id] ?? null,
      });
    }
  }

  // Diff learned facility unlocks against static FACILITIES unlocks
  const allLearned = buildLearnedFacilityUnlocks(db.recipes, db.recipeMeta);
  const staticBySlug = new Map<string, Record<number, number>>(
    FACILITIES.map((f) => [normalizeFacilitySlug(f.slug), f.unlocks]),
  );
  const customLearnedUnlocks: Record<string, Record<number, number>> = {};
  let learnedUnlockCount = 0;

  for (const [slug, levels] of Object.entries(allLearned)) {
    const baseUnlocks = staticBySlug.get(slug) ?? {};
    for (const [lvStr, rv] of Object.entries(levels)) {
      const lv = Number(lvStr);
      if (baseUnlocks[lv] !== rv) {
        if (!customLearnedUnlocks[slug]) customLearnedUnlocks[slug] = {};
        customLearnedUnlocks[slug][lv] = rv;
        learnedUnlockCount += 1;
      }
    }
  }

  const itemAuditMeta: Record<string, RecordAuditMeta> = {};
  for (const id of [...createdItems.map((x) => x.id), ...editedItems.map((x) => x.id)]) {
    const m = db.itemMeta.get(id);
    if (m) itemAuditMeta[id] = m;
  }

  const recipeAuditMeta: Record<string, RecordAuditMeta> = {};
  for (const id of [...createdRecipes.map((x) => x.id), ...editedRecipes.map((x) => x.id)]) {
    const m = db.recipeMeta.get(id);
    if (m) recipeAuditMeta[id] = m;
  }

  const facilityAuditMeta: Record<string, RecordAuditMeta> = {};
  for (const id of [
    ...createdFacilities.map((x) => x.id),
    ...editedFacilities.map((x) => x.id),
  ]) {
    const m = db.facilityMeta.get(id);
    if (m) facilityAuditMeta[id] = m;
  }

  const eventAuditMeta: Record<string, RecordAuditMeta> = {};
  for (const id of [...createdEvents.map((x) => x.id), ...editedEvents.map((x) => x.id)]) {
    const m = db.eventMeta.get(id);
    if (m) eventAuditMeta[id] = m;
  }

  const payload: CustomCatalogExportPayload = {
    format: 'homeland_forge_custom_catalog_v1',
    exportedAt: new Date().toISOString(),
    counts: {
      createdItems: createdItems.length,
      editedItems: editedItems.length,
      createdRecipes: createdRecipes.length,
      editedRecipes: editedRecipes.length,
      createdFacilities: createdFacilities.length,
      editedFacilities: editedFacilities.length,
      createdEvents: createdEvents.length,
      editedEvents: editedEvents.length,
    },
    learnedFacilityUnlocks: customLearnedUnlocks,
    createdItems,
    editedItems,
    createdRecipes,
    editedRecipes,
    createdFacilities,
    editedFacilities,
    createdEvents,
    editedEvents,
    auditMeta: {
      item: itemAuditMeta,
      recipe: recipeAuditMeta,
      facility: facilityAuditMeta,
      event: eventAuditMeta,
    },
  };

  const totalChanges =
    createdItems.length +
    editedItems.length +
    createdRecipes.length +
    editedRecipes.length +
    createdFacilities.length +
    editedFacilities.length +
    createdEvents.length +
    editedEvents.length;

  return {
    payload,
    jsonText: JSON.stringify(payload, null, 2),
    totalChanges,
    learnedUnlockCount,
  };
}
