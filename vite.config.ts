import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {sealTransportEnvelope} from './src/db/transportSeal.ts';
import {readEncryptedJsonFile} from './src/db/vaultCrypto.ts';

const rootDir = import.meta.dirname;
const VIRTUAL_VAULT_ID = 'virtual:static-vault-fallback';
const RESOLVED_VIRTUAL_VAULT_ID = `\0${VIRTUAL_VAULT_ID}`;

interface JsonCatalogEnvelope {
  dataset_version?: string;
  records?: unknown[];
}

function getSealedVaultPayload() {
  const vaultDir = path.resolve(rootDir, 'data/vault');
  const manifest = readEncryptedJsonFile<Record<string, unknown>>(
    path.join(vaultDir, 'catalog_manifest.enc'),
  );
  const itemsFile = readEncryptedJsonFile<JsonCatalogEnvelope>(path.join(vaultDir, 'items.enc'));
  const recipesFile = readEncryptedJsonFile<JsonCatalogEnvelope>(path.join(vaultDir, 'recipes.enc'));
  const facilitiesFile = readEncryptedJsonFile<JsonCatalogEnvelope>(
    path.join(vaultDir, 'facilities.enc'),
  );
  const eventsFile = readEncryptedJsonFile<JsonCatalogEnvelope>(path.join(vaultDir, 'events.enc'));

  const currentVersion = String(manifest.dataset_version || itemsFile.dataset_version || '1.5.1');
  const generatedDate = String(manifest.generated_date || '2026-11-26');

  const live = {
    datasetVersion: currentVersion,
    generatedDate,
    manifest,
    items: itemsFile.records || [],
    recipes: recipesFile.records || [],
    facilities: facilitiesFile.records || [],
    events: eventsFile.records || [],
  };

  let baseline = live;
  const backupPath = path.join(vaultDir, 'baseline_v1_0_0_backup.enc');
  if (fs.existsSync(backupPath)) {
    try {
      const backup = readEncryptedJsonFile<{
        datasetVersion?: string;
        files?: Record<string, JsonCatalogEnvelope>;
      }>(backupPath);
      if (
        backup.files?.['items.json'] &&
        (!backup.datasetVersion || backup.datasetVersion === currentVersion)
      ) {
        baseline = {
          datasetVersion: currentVersion,
          generatedDate,
          manifest,
          items: backup.files['items.json']?.records || live.items,
          recipes: backup.files['recipes.json']?.records || live.recipes,
          facilities: backup.files['facilities.json']?.records || live.facilities,
          events: backup.files['events.json']?.records || live.events,
        };
      }
    } catch {
      // keep live as baseline fallback
    }
  }

  let auditStore: Record<string, unknown> = {
    schemaVersion: 1,
    auditVersion: 1,
    updatedAt: new Date().toISOString(),
    auditMeta: {item: {}, recipe: {}, facility: {}, event: {}},
    history: [],
  };
  const auditPath = path.join(vaultDir, 'audit_store.enc');
  if (fs.existsSync(auditPath)) {
    try {
      const parsed = readEncryptedJsonFile<Record<string, unknown>>(auditPath);
      auditStore = {
        ...auditStore,
        ...parsed,
        auditMeta: {
          item: {},
          recipe: {},
          facility: {},
          event: {},
          ...((parsed.auditMeta as Record<string, unknown>) || {}),
        },
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
    } catch {
      // keep default empty audit store
    }
  }

  return sealTransportEnvelope({
    live,
    baseline,
    auditStore,
    persistenceInfo: {
      writable: false,
      environment: 'production',
      files: {
        item: 'items.json',
        recipe: 'recipes.json',
        facility: 'facilities.json',
        event: 'events.json',
      },
    },
  });
}

export default defineConfig(() => {
  let isBuild = false;
  let cachedSealedVault: ReturnType<typeof getSealedVaultPayload> | null = null;
  const resolveSealedVault = () => {
    if (!cachedSealedVault) {
      cachedSealedVault = getSealedVaultPayload();
    }
    return cachedSealedVault;
  };

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'emit-static-vault-fallback',
        configResolved(config) {
          isBuild = config.command === 'build';
        },
        resolveId(id) {
          if (id === VIRTUAL_VAULT_ID) {
            return RESOLVED_VIRTUAL_VAULT_ID;
          }
        },
        load(id) {
          if (id === RESOLVED_VIRTUAL_VAULT_ID) {
            if (!isBuild) {
              return 'export default null;';
            }
            return `export default ${JSON.stringify(resolveSealedVault())};`;
          }
        },
        generateBundle() {
          if (!isBuild) {
            return;
          }
          this.emitFile({
            type: 'asset',
            fileName: 'vault-state.json',
            source: JSON.stringify(resolveSealedVault()),
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'obfuscate-production-bundles',
        apply: 'build',
        enforce: 'post' as const,
        async generateBundle(_options, bundle) {
          const {default: JavaScriptObfuscator} = await import('javascript-obfuscator');
          const obfOptions = {
            compact: true,
            controlFlowFlattening: false,
            deadCodeInjection: false,
            debugProtection: false,
            disableConsoleOutput: false,
            identifierNamesGenerator: 'hexadecimal' as const,
            numbersToExpressions: false,
            renameGlobals: false,
            selfDefending: false,
            simplify: true,
            splitStrings: false,
            stringArray: true,
            stringArrayCallsTransform: false,
            stringArrayEncoding: ['base64'] as ['base64'],
            stringArrayIndexShift: true,
            stringArrayRotate: true,
            stringArrayShuffle: true,
            stringArrayWrappersCount: 1,
            stringArrayWrappersType: 'variable' as const,
            stringArrayThreshold: 0.75,
            target: 'browser' as const,
          };

          for (const [fileName, output] of Object.entries(bundle)) {
            if (!fileName.endsWith('.js') || fileName.includes('vendor')) continue;
            if (fileName.includes('static-vault-fallback')) continue;
            if (output.type === 'chunk') {
              if (output.code.includes('__hf_sealed') && output.code.length > 250_000) {
                continue;
              }
              output.code = JavaScriptObfuscator.obfuscate(output.code, obfOptions).getObfuscatedCode();
            } else if (output.type === 'asset') {
              const sourceText =
                typeof output.source === 'string'
                  ? output.source
                  : Buffer.from(output.source).toString('utf8');
              if (sourceText.includes('__hf_sealed') && sourceText.length > 250_000) {
                continue;
              }
              output.source = JavaScriptObfuscator.obfuscate(sourceText, obfOptions).getObfuscatedCode();
            }
          }
        },
      },
    ],
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              return 'vendor';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
