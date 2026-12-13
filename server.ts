import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  decryptJsonPayload,
  encryptJsonPayload,
  readEncryptedJsonFile,
  writeEncryptedJsonFileAtomic,
} from './src/db/vaultCrypto.ts';
import { sealTransportEnvelope } from './src/db/transportSeal.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const VAULT_DIR = path.join(DATA_DIR, 'vault');
const AUDIT_STORE_PATH = path.join(VAULT_DIR, 'audit_store.enc');
const BASELINE_BACKUP_PATH = path.join(VAULT_DIR, 'baseline_v1_0_0_backup.enc');
const RUNTIME_MIRROR_PATH = path.join(os.tmpdir(), 'homeland-forge-runtime-mirror.enc');

type EntityType = 'item' | 'recipe' | 'facility' | 'event';

interface JsonCatalogEnvelope<T extends Record<string, unknown> = Record<string, unknown>> {
  project?: string;
  dataset_version?: string;
  entity?: string;
  count?: number;
  records: T[];
  [key: string]: unknown;
}

interface AuditStoreData {
  schemaVersion: number;
  auditVersion: number;
  updatedAt: string;
  auditMeta: {
    item: Record<string, Record<string, unknown>>;
    recipe: Record<string, Record<string, unknown>>;
    facility: Record<string, Record<string, unknown>>;
    event: Record<string, Record<string, unknown>>;
  };
  history: Array<Record<string, unknown>>;
}

const ENTITY_TO_FILENAME: Record<EntityType, string> = {
  item: 'items.json',
  recipe: 'recipes.json',
  facility: 'facilities.json',
  event: 'events.json',
};

const SOURCE_FILES = [
  'items.json',
  'recipes.json',
  'facilities.json',
  'events.json',
  'event_items.json',
  'event_recipes.json',
] as const;

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T> | T): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => undefined);
  return next;
}

function ensureDataDir() {
  if (!fs.existsSync(VAULT_DIR)) {
    fs.mkdirSync(VAULT_DIR, { recursive: true });
  }
}

function resolveVaultFilePath(filename: string): string {
  const base = path.basename(filename, '.json');
  return path.join(VAULT_DIR, `${base}.enc`);
}

function catalogFileExists(filename: string): boolean {
  return (
    fs.existsSync(resolveVaultFilePath(filename)) ||
    fs.existsSync(path.resolve(__dirname, filename))
  );
}

function readJsonFile<T = Record<string, unknown>>(filename: string): T {
  const vaultPath = resolveVaultFilePath(filename);
  if (fs.existsSync(vaultPath)) {
    return readEncryptedJsonFile<T>(vaultPath);
  }
  const legacyPath = path.resolve(__dirname, filename);
  const raw = fs.readFileSync(legacyPath, 'utf8');
  return decryptJsonPayload<T>(raw);
}

function writeJsonFileAtomic(filename: string, data: unknown) {
  ensureDataDir();
  writeEncryptedJsonFileAtomic(resolveVaultFilePath(filename), data);
}

function isSourceWritable(): boolean {
  try {
    ensureDataDir();
    fs.accessSync(VAULT_DIR, fs.constants.W_OK);
    for (const file of ['items.json', 'recipes.json', 'facilities.json', 'events.json']) {
      const target = fs.existsSync(resolveVaultFilePath(file))
        ? resolveVaultFilePath(file)
        : path.resolve(__dirname, file);
      fs.accessSync(target, fs.constants.W_OK);
    }
    return true;
  } catch {
    return false;
  }
}

function isReadOnlyFsError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === 'EACCES' || code === 'EROFS' || code === 'EPERM';
}

function computeCatalogFilesHash(): string {
  const hash = crypto.createHash('sha256');
  for (const fn of SOURCE_FILES) {
    const vaultPath = resolveVaultFilePath(fn);
    const fullPath = fs.existsSync(vaultPath) ? vaultPath : path.resolve(__dirname, fn);
    hash.update(fn);
    if (fs.existsSync(fullPath)) {
      hash.update(fs.readFileSync(fullPath));
    }
  }
  return hash.digest('hex');
}

function computeAuditStoreHash(): string {
  const hash = crypto.createHash('sha256');
  if (fs.existsSync(AUDIT_STORE_PATH)) {
    hash.update(fs.readFileSync(AUDIT_STORE_PATH));
  }
  return hash.digest('hex');
}

interface RuntimeMirrorSnapshot {
  baseHash: string;
  baseAuditHash: string;
  mirrorHash: string;
  mirrorAuditHash: string;
  updatedAt: string;
  files: Record<string, unknown>;
  auditStore: AuditStoreData;
}

function readRuntimeMirror(): RuntimeMirrorSnapshot | null {
  try {
    if (!fs.existsSync(RUNTIME_MIRROR_PATH)) return null;
    const parsed = readEncryptedJsonFile<Partial<RuntimeMirrorSnapshot>>(RUNTIME_MIRROR_PATH);
    if (!parsed.baseHash || !parsed.files) return null;
    return parsed as RuntimeMirrorSnapshot;
  } catch {
    return null;
  }
}

function saveRuntimeMirror(baseHash: string, baseAuditHash: string) {
  try {
    const files: Record<string, unknown> = {};
    for (const fn of SOURCE_FILES) {
      if (catalogFileExists(fn)) {
        files[fn] = readJsonFile(fn);
      }
    }
    const snapshot: RuntimeMirrorSnapshot = {
      baseHash,
      baseAuditHash,
      mirrorHash: computeCatalogFilesHash(),
      mirrorAuditHash: computeAuditStoreHash(),
      updatedAt: new Date().toISOString(),
      files,
      auditStore: readAuditStore(),
    };
    const tempPath = `${RUNTIME_MIRROR_PATH}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, `${encryptJsonPayload(snapshot)}\n`, 'utf8');
    fs.renameSync(tempPath, RUNTIME_MIRROR_PATH);
  } catch (err) {
    console.warn('Unable to write runtime mirror snapshot:', err);
  }
}

function restoreRuntimeMirrorIfReverted(): boolean {
  const mirror = readRuntimeMirror();
  if (!mirror) return false;
  const hasCatalogChanges = mirror.mirrorHash !== mirror.baseHash;
  const hasAuditChanges =
    Boolean(mirror.baseAuditHash) && mirror.mirrorAuditHash !== mirror.baseAuditHash;
  if (!hasCatalogChanges && !hasAuditChanges) return false;

  const currentHash = computeCatalogFilesHash();
  const currentAuditHash = computeAuditStoreHash();
  const catalogReverted = currentHash === mirror.baseHash;
  const auditReverted = !mirror.baseAuditHash || currentAuditHash === mirror.baseAuditHash;
  if (!catalogReverted || !auditReverted) return false;

  try {
    ensureBaselineBackup();
    for (const [fn, data] of Object.entries(mirror.files)) {
      if ((SOURCE_FILES as readonly string[]).includes(fn) && data) {
        writeJsonFileAtomic(fn, data);
      }
    }
    if (mirror.auditStore) {
      writeAuditStore(mirror.auditStore);
    }
    console.log(
      `[DB MIRROR] Restored runtime JSON edits from ${RUNTIME_MIRROR_PATH} after workspace sync`,
    );
    return true;
  } catch (err) {
    console.error('Failed restoring runtime JSON edits from mirror:', err);
    return false;
  }
}

function clearRuntimeMirror() {
  try {
    fs.rmSync(RUNTIME_MIRROR_PATH, { force: true });
  } catch {
    // ignore cleanup error
  }
}

function ensureBaselineBackup() {
  ensureDataDir();
  const manifest = readJsonFile<Record<string, unknown>>('catalog_manifest.json');
  const currentVersion = String(manifest.dataset_version || '1.5.1');
  if (fs.existsSync(BASELINE_BACKUP_PATH)) {
    try {
      const existing = readEncryptedJsonFile<{
        datasetVersion?: string;
        files?: Record<string, JsonCatalogEnvelope>;
      }>(BASELINE_BACKUP_PATH);
      const existingItemVer = existing.files?.['items.json']?.dataset_version;
      if (
        existing.datasetVersion === currentVersion &&
        existingItemVer === currentVersion
      ) {
        return;
      }
    } catch {
      // fall through and regenerate
    }
  }
  const backup: Record<string, unknown> = {
    backedUpAt: new Date().toISOString(),
    datasetVersion: currentVersion,
    files: {},
  };
  const filesMap: Record<string, unknown> = {};
  for (const fn of SOURCE_FILES) {
    if (catalogFileExists(fn)) {
      filesMap[fn] = readJsonFile(fn);
    }
  }
  backup.files = filesMap;
  writeEncryptedJsonFileAtomic(BASELINE_BACKUP_PATH, backup);
}

function readBaselineBundle() {
  const manifest = readJsonFile<Record<string, unknown>>('catalog_manifest.json');
  const currentVersion = String(manifest.dataset_version || '1.5.1');
  if (fs.existsSync(BASELINE_BACKUP_PATH)) {
    try {
      const backup = readEncryptedJsonFile<{
        datasetVersion?: string;
        files?: Record<string, JsonCatalogEnvelope>;
      }>(BASELINE_BACKUP_PATH);
      if (
        backup.files?.['items.json'] &&
        (!backup.datasetVersion || backup.datasetVersion === currentVersion)
      ) {
        return {
          datasetVersion: currentVersion,
          generatedDate: String(manifest.generated_date || '2026-11-26'),
          manifest,
          items: backup.files['items.json']?.records || [],
          recipes: backup.files['recipes.json']?.records || [],
          facilities: backup.files['facilities.json']?.records || [],
          events: backup.files['events.json']?.records || [],
        };
      }
    } catch {
      // fallback to live files below
    }
  }

  return {
    datasetVersion: currentVersion,
    generatedDate: String(manifest.generated_date || '2026-11-26'),
    manifest,
    items: readJsonFile<JsonCatalogEnvelope>('items.json').records || [],
    recipes: readJsonFile<JsonCatalogEnvelope>('recipes.json').records || [],
    facilities: readJsonFile<JsonCatalogEnvelope>('facilities.json').records || [],
    events: readJsonFile<JsonCatalogEnvelope>('events.json').records || [],
  };
}

function readLiveBundle() {
  const manifest = readJsonFile<Record<string, unknown>>('catalog_manifest.json');
  const itemsFile = readJsonFile<JsonCatalogEnvelope>('items.json');
  const recipesFile = readJsonFile<JsonCatalogEnvelope>('recipes.json');
  const facilitiesFile = readJsonFile<JsonCatalogEnvelope>('facilities.json');
  const eventsFile = readJsonFile<JsonCatalogEnvelope>('events.json');

  return {
    datasetVersion: String(manifest.dataset_version || itemsFile.dataset_version || '1.5.1'),
    generatedDate: String(manifest.generated_date || '2026-11-26'),
    manifest,
    items: itemsFile.records || [],
    recipes: recipesFile.records || [],
    facilities: facilitiesFile.records || [],
    events: eventsFile.records || [],
  };
}

function createEmptyAuditStore(): AuditStoreData {
  return {
    schemaVersion: 1,
    auditVersion: 1,
    updatedAt: new Date().toISOString(),
    auditMeta: {
      item: {},
      recipe: {},
      facility: {},
      event: {},
    },
    history: [],
  };
}

function readAuditStore(): AuditStoreData {
  ensureDataDir();
  if (!fs.existsSync(AUDIT_STORE_PATH)) {
    const initial = createEmptyAuditStore();
    writeEncryptedJsonFileAtomic(AUDIT_STORE_PATH, initial);
    return initial;
  }
  try {
    const parsed = readEncryptedJsonFile<Partial<AuditStoreData>>(AUDIT_STORE_PATH);
    return {
      ...createEmptyAuditStore(),
      ...parsed,
      auditMeta: {
        item: {},
        recipe: {},
        facility: {},
        event: {},
        ...(parsed.auditMeta || {}),
      },
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch (err) {
    console.error('Failed to read encrypted audit store, falling back to empty store:', err);
    return createEmptyAuditStore();
  }
}

function writeAuditStore(store: AuditStoreData): AuditStoreData {
  ensureDataDir();
  const nextData: AuditStoreData = {
    ...createEmptyAuditStore(),
    ...store,
    updatedAt: new Date().toISOString(),
  };
  writeEncryptedJsonFileAtomic(AUDIT_STORE_PATH, nextData);
  return nextData;
}

function mergeRecord(
  base: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const [key, val] of Object.entries(patch)) {
    if (key === 'id') continue; // Never mutate primary key via patch
    if (val === undefined) continue;
    if (
      (key === 'name' || key === 'description') &&
      base[key] &&
      typeof base[key] === 'object' &&
      !Array.isArray(base[key]) &&
      val &&
      typeof val === 'object' &&
      !Array.isArray(val)
    ) {
      result[key] = {
        ...(base[key] as Record<string, unknown>),
        ...(val as Record<string, unknown>),
      };
    } else if (
      key === 'season_order' &&
      val !== null &&
      typeof val === 'object' &&
      !Array.isArray(val)
    ) {
      const baseSO =
        base.season_order && typeof base.season_order === 'object'
          ? (base.season_order as Record<string, unknown>)
          : {};
      result.season_order = {
        ...baseSO,
        ...(val as Record<string, unknown>),
      };
    } else {
      result[key] = val;
    }
  }
  return result;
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
    if (JSON.stringify(prevVal) === JSON.stringify(nextVal)) continue;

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

function validateRecordPayload(
  entityType: EntityType,
  record: Record<string, unknown>,
): string | null {
  const nonNegativeFieldsByEntity: Record<EntityType, string[]> = {
    item: [
      'purchase_price',
      'shop_price',
      'sell_price',
      'comfort',
      'load',
      'placement_limit',
      'food_energy',
      'motorhome_level_required',
    ],
    recipe: [
      'output_quantity',
      'workload',
      'production_time_seconds',
      'energy_required',
      'facility_level_required',
      'motorhome_level_required',
      'aniimo_ability_level_required',
      'sell_value',
    ],
    facility: ['max_level', 'motorhome_unlock_level', 'capacity', 'aniimo_slots', 'energy'],
    event: ['motorhome_level_required'],
  };

  if (entityType === 'item' || entityType === 'facility' || entityType === 'event') {
    const name = record.name as { en?: unknown } | undefined;
    if (!name || typeof name !== 'object' || typeof name.en !== 'string' || !name.en.trim()) {
      return 'Record name.en must be a non-empty string.';
    }
  }

  if (entityType === 'recipe') {
    if (typeof record.output_item_id !== 'string' || !record.output_item_id.trim()) {
      return 'Recipe output_item_id must be a non-empty string.';
    }
    if (Array.isArray(record.ingredients)) {
      for (const ing of record.ingredients) {
        if (!ing || typeof ing !== 'object') return 'Invalid ingredient entry.';
        const q = (ing as { quantity?: unknown }).quantity;
        if (q !== null && q !== undefined && (typeof q !== 'number' || Number.isNaN(q) || q < 0)) {
          return 'Ingredient quantity cannot be negative or NaN.';
        }
      }
    }
    if (record.byproduct !== undefined && record.byproduct !== null) {
      if (typeof record.byproduct !== 'object' || Array.isArray(record.byproduct)) {
        return 'Invalid byproduct entry.';
      }
      const byp = record.byproduct as { item_id?: unknown; quantity?: unknown };
      if (typeof byp.item_id !== 'string' || !byp.item_id.trim()) {
        return 'Byproduct item_id must be a non-empty string.';
      }
      if (
        byp.quantity !== null &&
        byp.quantity !== undefined &&
        (typeof byp.quantity !== 'number' || Number.isNaN(byp.quantity) || byp.quantity < 0)
      ) {
        return 'Byproduct quantity cannot be negative or NaN.';
      }
    }
  }

  for (const field of nonNegativeFieldsByEntity[entityType]) {
    const val = record[field];
    if (val !== null && val !== undefined && (typeof val !== 'number' || Number.isNaN(val) || val < 0)) {
      return `Field "${field}" must be null or a non-negative number.`;
    }
  }

  return null;
}

function isEntityType(val: string): val is EntityType {
  return val === 'item' || val === 'recipe' || val === 'facility' || val === 'event';
}

function getEntityDisplayName(entityType: EntityType, rec: Record<string, unknown>, id: string): string {
  if (entityType === 'recipe') {
    return String(rec.output_item_id || id);
  }
  const n = rec.name as { en?: unknown } | undefined;
  return String(n?.en || id);
}

async function startServer() {
  restoreRuntimeMirrorIfReverted();
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      writable: isSourceWritable(),
      environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
    });
  });

  app.get('/api/database/state', (_req, res) => {
    try {
      restoreRuntimeMirrorIfReverted();
      const live = readLiveBundle();
      const baseline = readBaselineBundle();
      const auditStore = readAuditStore();
      res.json(
        sealTransportEnvelope({
          live,
          baseline,
          auditStore,
          persistenceInfo: {
            writable: isSourceWritable(),
            environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
            files: ENTITY_TO_FILENAME,
          },
        }),
      );
    } catch (err) {
      console.error('Error loading database state:', err);
      res.status(500).json({ error: 'Failed to load database state' });
    }
  });

  app.get('/api/database/export-file/:entityType', (req, res) => {
    const { entityType } = req.params;
    if (!isEntityType(entityType)) {
      res.status(400).json({ error: 'Invalid entity type' });
      return;
    }
    try {
      const filename = ENTITY_TO_FILENAME[entityType];
      const data = readJsonFile(filename);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(`${JSON.stringify(data, null, 2)}\n`);
    } catch (err) {
      console.error('Export error:', err);
      res.status(500).json({ error: 'Failed to export source JSON file' });
    }
  });

  // Direct PATCH / POST update of a single record inside items.json / recipes.json / facilities.json / events.json
  const handleUpdateRecord = async (req: express.Request, res: express.Response) => {
    const { entityType, id } = req.params;
    if (!isEntityType(entityType)) {
      res.status(400).json({ error: 'Invalid entity type' });
      return;
    }

    const body = (req.body || {}) as {
      patch?: Record<string, unknown>;
      note?: string;
      changeSource?: string;
      fieldStates?: Record<string, string>;
      auditMetaPatch?: Record<string, unknown>;
    };

    if (!body.patch || typeof body.patch !== 'object' || Array.isArray(body.patch)) {
      res.status(400).json({ error: 'Missing patch object' });
      return;
    }

    const filename = ENTITY_TO_FILENAME[entityType];

    try {
      const result = await enqueueWrite(() => {
        restoreRuntimeMirrorIfReverted();
        ensureBaselineBackup();
        const existingMirror = readRuntimeMirror();
        const mirrorBaseHash = existingMirror?.baseHash || computeCatalogFilesHash();
        const mirrorBaseAuditHash = existingMirror?.baseAuditHash || computeAuditStoreHash();
        const catalog = readJsonFile<JsonCatalogEnvelope>(filename);
        const idx = catalog.records.findIndex((r) => r.id === id);
        if (idx === -1) {
          return { status: 404 as const, payload: { error: `Record "${id}" not found in ${filename}` } };
        }

        const prevRecord = catalog.records[idx];
        const nextRecord = mergeRecord(prevRecord, body.patch!);
        const validationErr = validateRecordPayload(entityType, nextRecord);
        if (validationErr) {
          return { status: 400 as const, payload: { error: validationErr } };
        }

        const diffs = flattenDiffFields(prevRecord, nextRecord);
        catalog.records[idx] = nextRecord;
        catalog.count = catalog.records.length;

        try {
          writeJsonFileAtomic(filename, catalog);

          // Synchronize event_items / event_recipes if the matching ID lives there too
          if (entityType === 'item' && catalogFileExists('event_items.json')) {
            const eventCatalog = readJsonFile<JsonCatalogEnvelope>('event_items.json');
            const evIdx = eventCatalog.records.findIndex((r) => r.id === id);
            if (evIdx >= 0) {
              eventCatalog.records[evIdx] = nextRecord;
              eventCatalog.count = eventCatalog.records.length;
              writeJsonFileAtomic('event_items.json', eventCatalog);
            }
          } else if (entityType === 'recipe' && catalogFileExists('event_recipes.json')) {
            const eventCatalog = readJsonFile<JsonCatalogEnvelope>('event_recipes.json');
            const evIdx = eventCatalog.records.findIndex((r) => r.id === id);
            if (evIdx >= 0) {
              eventCatalog.records[evIdx] = nextRecord;
              eventCatalog.count = eventCatalog.records.length;
              writeJsonFileAtomic('event_recipes.json', eventCatalog);
            }
          }
        } catch (writeErr) {
          if (isReadOnlyFsError(writeErr)) {
            return {
              status: 403 as const,
              payload: {
                ok: false,
                readOnly: true,
                filename,
                generatedFileContent: `${JSON.stringify(catalog, null, 2)}\n`,
                error: `Filesystem is read-only; cannot overwrite ${filename} directly.`,
              },
            };
          }
          throw writeErr;
        }

        const auditStore = readAuditStore();
        const now = new Date().toISOString();
        const entityName = getEntityDisplayName(entityType, nextRecord, id);

        const newEntries = diffs.map((d, index) => ({
          id: `hist_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: now,
          entityType,
          entityId: id,
          entityName,
          field: d.field,
          previousValue: d.previousValue,
          newValue: d.newValue,
          changeSource: body.changeSource || 'manual_audit',
          note: body.note || '',
        }));

        const prevMeta = (auditStore.auditMeta[entityType][id] || {
          auditStatus: 'unreviewed',
          reviewedAt: null,
          reviewedSource: '',
          sourceUrl: '',
          fieldStates: {},
          fieldsNeedingConfirmation: [],
          conflictNotes: '',
          auditNotes: '',
          createdInAudit: false,
          modifiedInAudit: false,
          isFavorite: false,
        }) as Record<string, unknown>;

        if (
          body.auditMetaPatch?.auditStatus &&
          body.auditMetaPatch.auditStatus !== (prevMeta.auditStatus || 'unreviewed')
        ) {
          newEntries.push({
            id: `hist_${Date.now()}_status_${Math.random().toString(36).slice(2, 7)}`,
            timestamp: now,
            entityType,
            entityId: id,
            entityName,
            field: 'auditStatus',
            previousValue: prevMeta.auditStatus || 'unreviewed',
            newValue: body.auditMetaPatch.auditStatus,
            changeSource: body.changeSource || 'manual_audit',
            note: body.note || '',
          });
        }

        const nextMeta = {
          ...prevMeta,
          ...(body.auditMetaPatch || {}),
          fieldStates: {
            ...((prevMeta.fieldStates as Record<string, unknown>) || {}),
            ...(body.fieldStates || {}),
          },
          modifiedInAudit: Boolean(prevMeta.modifiedInAudit) || diffs.length > 0,
          reviewedAt:
            (body.auditMetaPatch?.reviewedAt as string | null | undefined) ||
            (diffs.length > 0 || body.auditMetaPatch?.auditStatus ? now : prevMeta.reviewedAt),
        };

        const updatedAuditStore = writeAuditStore({
          ...auditStore,
          auditVersion: auditStore.auditVersion + 1,
          auditMeta: {
            ...auditStore.auditMeta,
            [entityType]: {
              ...auditStore.auditMeta[entityType],
              [id]: nextMeta,
            },
          },
          history: [...newEntries, ...auditStore.history].slice(0, 1500),
        });

        saveRuntimeMirror(mirrorBaseHash, mirrorBaseAuditHash);

        console.log(
          `[DB WRITE] Updated ${entityType} "${id}" in ${filename} (${diffs.length} field diffs)`,
        );

        return {
          status: 200 as const,
          payload: {
            ok: true,
            sourceFile: filename,
            record: nextRecord,
            auditStore: updatedAuditStore,
          },
        };
      });

      res.status(result.status).json(result.payload);
    } catch (err) {
      console.error(`Error updating ${entityType} "${id}" in ${filename}:`, err);
      res.status(500).json({ error: `Failed to update ${filename}` });
    }
  };

  app.patch('/api/database/:entityType/:id', handleUpdateRecord);
  app.post('/api/database/:entityType/:id/update', handleUpdateRecord);

  // Verify live disk files in data/vault against client expectations
  app.get('/api/database/verify-sync', (_req, res) => {
    try {
      restoreRuntimeMirrorIfReverted();
      const live = readLiveBundle();
      const auditStore = readAuditStore();
      const vaultFilesPresent = SOURCE_FILES.every((fn) =>
        fs.existsSync(resolveVaultFilePath(fn)),
      );
      res.json(
        sealTransportEnvelope({
          ok: true,
          writable: isSourceWritable(),
          vaultFilesPresent,
          environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
          checkedAt: new Date().toISOString(),
          live,
          auditStore,
        }),
      );
    } catch (err) {
      console.error('Error verifying database disk sync:', err);
      res.status(500).json({ ok: false, error: 'Failed to verify disk vault state' });
    }
  });

  // Import full snapshot backup directly into the source JSON files
  app.post('/api/database/import', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        resolvedSnapshot?: {
          items?: Array<Record<string, unknown>>;
          recipes?: Array<Record<string, unknown>>;
          facilities?: Array<Record<string, unknown>>;
          events?: Array<Record<string, unknown>>;
        };
        auditMeta?: AuditStoreData['auditMeta'];
        history?: Array<Record<string, unknown>>;
      };

      const snap = body.resolvedSnapshot;
      if (!snap || (!snap.items && !snap.recipes && !snap.facilities && !snap.events)) {
        res.status(400).json({ error: 'Missing resolvedSnapshot payload' });
        return;
      }

      const entityMap: Array<[EntityType, Array<Record<string, unknown>> | undefined]> = [
        ['item', snap.items],
        ['recipe', snap.recipes],
        ['facility', snap.facilities],
        ['event', snap.events],
      ];
      for (const [eType, records] of entityMap) {
        if (!Array.isArray(records)) continue;
        for (const rec of records) {
          if (!rec || typeof rec !== 'object' || typeof rec.id !== 'string' || !rec.id.trim()) {
            res.status(400).json({ error: `Invalid ${eType} record missing id in import payload.` });
            return;
          }
          const validationErr = validateRecordPayload(eType, rec);
          if (validationErr) {
            res.status(400).json({ error: `${eType} "${rec.id}": ${validationErr}` });
            return;
          }
        }
      }

      const saved = await enqueueWrite(() => {
        restoreRuntimeMirrorIfReverted();
        ensureBaselineBackup();
        const existingMirror = readRuntimeMirror();
        const mirrorBaseHash = existingMirror?.baseHash || computeCatalogFilesHash();
        const mirrorBaseAuditHash = existingMirror?.baseAuditHash || computeAuditStoreHash();
        const updates: Array<[string, Array<Record<string, unknown>> | undefined]> = [
          ['items.json', snap.items],
          ['recipes.json', snap.recipes],
          ['facilities.json', snap.facilities],
          ['events.json', snap.events],
        ];
        for (const [fn, records] of updates) {
          if (!Array.isArray(records)) continue;
          const envelope = readJsonFile<JsonCatalogEnvelope>(fn);
          envelope.records = records;
          envelope.count = records.length;
          writeJsonFileAtomic(fn, envelope);

          if (fn === 'items.json' && catalogFileExists('event_items.json')) {
            const evEnv = readJsonFile<JsonCatalogEnvelope>('event_items.json');
            const byId = new Map(records.map((r) => [String(r.id), r]));
            evEnv.records = evEnv.records.map((r) => byId.get(String(r.id)) ?? r);
            evEnv.count = evEnv.records.length;
            writeJsonFileAtomic('event_items.json', evEnv);
          } else if (fn === 'recipes.json' && catalogFileExists('event_recipes.json')) {
            const evEnv = readJsonFile<JsonCatalogEnvelope>('event_recipes.json');
            const byId = new Map(records.map((r) => [String(r.id), r]));
            evEnv.records = evEnv.records.map((r) => byId.get(String(r.id)) ?? r);
            evEnv.count = evEnv.records.length;
            writeJsonFileAtomic('event_recipes.json', evEnv);
          }
        }
        const current = readAuditStore();
        const updatedAudit = writeAuditStore({
          ...current,
          auditVersion: current.auditVersion + 1,
          auditMeta: body.auditMeta || current.auditMeta,
          history: Array.isArray(body.history) ? body.history.slice(0, 1500) : current.history,
        });
        saveRuntimeMirror(mirrorBaseHash, mirrorBaseAuditHash);
        return {
          live: readLiveBundle(),
          auditStore: updatedAudit,
        };
      });

      res.json({ ok: true, ...saved });
    } catch (err) {
      if (isReadOnlyFsError(err)) {
        res.status(403).json({
          ok: false,
          readOnly: true,
          error: 'Filesystem is read-only; cannot write catalog files directly.',
        });
        return;
      }
      console.error('Error importing backup into source JSON files:', err);
      res.status(500).json({ error: 'Failed to import JSON backup' });
    }
  });

  app.post('/api/database/reset', async (_req, res) => {
    try {
      const result = await enqueueWrite(() => {
        if (fs.existsSync(BASELINE_BACKUP_PATH)) {
          const backup = readEncryptedJsonFile<{
            files?: Record<string, unknown>;
          }>(BASELINE_BACKUP_PATH);
          if (backup.files) {
            for (const [fn, content] of Object.entries(backup.files)) {
              if (content) {
                writeJsonFileAtomic(fn, content);
              }
            }
          }
        }
        const resetAudit = writeAuditStore(createEmptyAuditStore());
        clearRuntimeMirror();
        return {
          ok: true,
          live: readLiveBundle(),
          baseline: readBaselineBundle(),
          auditStore: resetAudit,
        };
      });
      res.json(result);
    } catch (err) {
      console.error('Error resetting source JSON files:', err);
      res.status(500).json({ error: 'Failed to reset source JSON files' });
    }
  });

  // Direct POST to create a new record inside items.json / recipes.json / facilities.json / events.json
  app.post('/api/database/:entityType', async (req, res) => {
    const { entityType } = req.params;
    if (!isEntityType(entityType)) {
      res.status(400).json({ error: 'Invalid entity type' });
      return;
    }

    const body = (req.body || {}) as {
      record?: Record<string, unknown>;
      note?: string;
    };
    const record = body.record;
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id.trim()) {
      res.status(400).json({ error: 'Missing valid record with id' });
      return;
    }

    const validationErr = validateRecordPayload(entityType, record);
    if (validationErr) {
      res.status(400).json({ error: validationErr });
      return;
    }

    const filename = ENTITY_TO_FILENAME[entityType];

    try {
      const result = await enqueueWrite(() => {
        restoreRuntimeMirrorIfReverted();
        ensureBaselineBackup();
        const existingMirror = readRuntimeMirror();
        const mirrorBaseHash = existingMirror?.baseHash || computeCatalogFilesHash();
        const mirrorBaseAuditHash = existingMirror?.baseAuditHash || computeAuditStoreHash();
        const catalog = readJsonFile<JsonCatalogEnvelope>(filename);
        if (catalog.records.some((r) => r.id === record.id)) {
          return { status: 409 as const, payload: { error: `Record "${record.id}" already exists in ${filename}` } };
        }

        catalog.records.push(record);
        catalog.count = catalog.records.length;

        try {
          writeJsonFileAtomic(filename, catalog);

          if (
            entityType === 'item' &&
            record.availability === 'event_limited' &&
            catalogFileExists('event_items.json')
          ) {
            const evCatalog = readJsonFile<JsonCatalogEnvelope>('event_items.json');
            if (!evCatalog.records.some((r) => r.id === record.id)) {
              evCatalog.records.push(record);
              evCatalog.count = evCatalog.records.length;
              writeJsonFileAtomic('event_items.json', evCatalog);
            }
          } else if (
            entityType === 'recipe' &&
            record.availability === 'event_limited' &&
            catalogFileExists('event_recipes.json')
          ) {
            const evCatalog = readJsonFile<JsonCatalogEnvelope>('event_recipes.json');
            if (!evCatalog.records.some((r) => r.id === record.id)) {
              evCatalog.records.push(record);
              evCatalog.count = evCatalog.records.length;
              writeJsonFileAtomic('event_recipes.json', evCatalog);
            }
          }
        } catch (writeErr) {
          if (isReadOnlyFsError(writeErr)) {
            return {
              status: 403 as const,
              payload: {
                ok: false,
                readOnly: true,
                filename,
                generatedFileContent: `${JSON.stringify(catalog, null, 2)}\n`,
                error: `Filesystem is read-only; cannot write ${filename} directly.`,
              },
            };
          }
          throw writeErr;
        }

        const auditStore = readAuditStore();
        const now = new Date().toISOString();
        const id = String(record.id);
        const entityName = getEntityDisplayName(entityType, record, id);

        const nextMeta = {
          auditStatus: 'in_review',
          reviewedAt: now,
          reviewedSource: '',
          sourceUrl: '',
          fieldStates: {},
          fieldsNeedingConfirmation: [],
          conflictNotes: '',
          auditNotes: body.note || 'Created during Database Review',
          createdInAudit: true,
          modifiedInAudit: true,
          isFavorite: false,
        };

        const entry = {
          id: `hist_${Date.now()}_create_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: now,
          entityType,
          entityId: id,
          entityName,
          field: 'record',
          previousValue: null,
          newValue: record,
          changeSource: 'new_record',
          note: body.note || 'Created during Database Review',
        };

        const updatedAuditStore = writeAuditStore({
          ...auditStore,
          auditVersion: auditStore.auditVersion + 1,
          auditMeta: {
            ...auditStore.auditMeta,
            [entityType]: {
              ...auditStore.auditMeta[entityType],
              [id]: nextMeta,
            },
          },
          history: [entry, ...auditStore.history].slice(0, 1500),
        });

        saveRuntimeMirror(mirrorBaseHash, mirrorBaseAuditHash);

        return {
          status: 201 as const,
          payload: {
            ok: true,
            sourceFile: filename,
            record,
            auditStore: updatedAuditStore,
          },
        };
      });

      res.status(result.status).json(result.payload);
    } catch (err) {
      console.error(`Error creating ${entityType} in ${filename}:`, err);
      res.status(500).json({ error: `Failed to create record in ${filename}` });
    }
  });

  // Persist audit metadata / history changes (e.g. favorites, audit status, field statuses)
  app.put('/api/database/audit-meta', async (req, res) => {
    try {
      const saved = await enqueueWrite(() => {
        restoreRuntimeMirrorIfReverted();
        const existingMirror = readRuntimeMirror();
        const mirrorBaseHash = existingMirror?.baseHash || computeCatalogFilesHash();
        const mirrorBaseAuditHash = existingMirror?.baseAuditHash || computeAuditStoreHash();
        const body = (req.body || {}) as Partial<AuditStoreData>;
        const current = readAuditStore();
        const nextAudit = writeAuditStore({
          ...current,
          auditVersion: current.auditVersion + 1,
          auditMeta: {
            item: body.auditMeta?.item ?? current.auditMeta.item,
            recipe: body.auditMeta?.recipe ?? current.auditMeta.recipe,
            facility: body.auditMeta?.facility ?? current.auditMeta.facility,
            event: body.auditMeta?.event ?? current.auditMeta.event,
          },
          history: Array.isArray(body.history) ? body.history.slice(0, 1500) : current.history,
        });
        saveRuntimeMirror(mirrorBaseHash, mirrorBaseAuditHash);
        return nextAudit;
      });
      res.json({ ok: true, auditStore: saved });
    } catch (err) {
      console.error('Error saving audit metadata:', err);
      res.status(500).json({ error: 'Failed to persist audit metadata' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (/\.(webp|png|jpe?g|svg|woff2?|ico)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (path.basename(filePath) === 'index.html') {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('/{*path}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.use(
      '/assets',
      express.static(path.join(__dirname, 'public', 'assets'), {
        maxAge: '365d',
        immutable: true,
      }),
    );
    app.use('/src/assets/images', (req, res, next) => {
      if (req.method === 'GET' && !req.url.includes('?') && /\.(webp|png|jpe?g)$/i.test(req.path)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
      }
      next();
    });
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Homeland Forge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
