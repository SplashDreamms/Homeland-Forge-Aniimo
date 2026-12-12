import { useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  Upload,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Link2Off,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import type { EntityMetrics, EntityType } from '../../db/types';
import type { ReviewTranslationBundle } from '../../i18n/reviewTranslations';

export type ReviewSection =
  | 'dashboard'
  | 'items'
  | 'recipes'
  | 'facilities'
  | 'pending'
  | 'evolution'
  | 'machines'
  | 'synergy_map'
  | 'forced_items'
  | 'star_wish'
  | 'catalog';

interface AuditDashboardViewProps {
  t: ReviewTranslationBundle;
  onNavigateSection: (section: ReviewSection, quickFilter?: string) => void;
}

function EntitySummaryCard({
  title,
  metrics,
  t,
  onOpen,
  extraRow,
}: {
  title: string;
  metrics: EntityMetrics;
  t: ReviewTranslationBundle;
  onOpen: () => void;
  extraRow?: { label: string; value: number; accentClass?: string };
}) {
  return (
    <div className="flex flex-col justify-between rounded-md border border-[#8E5D2D]/65 bg-gradient-to-b from-[#F5DBAF] via-[#ECC68C] to-[#E0B36E] p-3.5 text-[#331808] shadow-[inset_0_1px_0_rgba(255,247,225,0.65),0_2px_8px_rgba(0,0,0,0.35)]">
      <div>
        <div className="flex items-baseline justify-between gap-2 border-b border-[#8E5D2D]/30 pb-2">
          <h3 className="font-display-book text-lg font-bold text-[#331808]">{title}</h3>
          <span className="font-mono text-xs font-bold tabular-nums text-[#5D3716]">
            {metrics.completionPct}%
          </span>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full border border-[#8E5D2D]/40 bg-[#C79B63]/45">
          <div
            className="h-full rounded-full bg-[#4E7A27] transition-all duration-300"
            style={{ width: `${metrics.completionPct}%` }}
          />
        </div>

        <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <dt className="truncate text-[#5C3419]">Total</dt>
            <dd className="shrink-0 font-mono font-bold tabular-nums text-[#2A1407]">{metrics.total}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="truncate text-[#5C3419]">{t.dashboard.verified}</dt>
            <dd className="shrink-0 font-mono font-bold tabular-nums text-[#2B5D17]">
              {metrics.verified}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="truncate text-[#5C3419]">{t.dashboard.partiallyVerified}</dt>
            <dd className="shrink-0 font-mono font-bold tabular-nums text-[#8F5C11]">
              {metrics.partiallyVerified}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="truncate text-[#5C3419]">{t.dashboard.pending}</dt>
            <dd className="shrink-0 font-mono font-bold tabular-nums text-[#331808]">
              {metrics.pending}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="truncate text-[#5C3419]" title={t.dashboard.missingRequired}>{t.dashboard.missingRequired}</dt>
            <dd className="shrink-0 font-mono font-bold tabular-nums text-[#9B5215]">
              {metrics.missingRequired}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#5C3419]">{t.dashboard.incorrectInfo}</dt>
            <dd className="font-mono font-bold tabular-nums text-[#9B281B]">
              {metrics.incorrect}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#5C3419]">{t.dashboard.sourceConflicts}</dt>
            <dd className="font-mono font-bold tabular-nums text-[#9B281B]">
              {metrics.conflicts}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#5C3419]">{t.dashboard.createdInAudit}</dt>
            <dd className="font-mono font-bold tabular-nums text-[#2B5D17]">
              {metrics.createdInAudit}
            </dd>
          </div>
          {extraRow && (
            <div className="col-span-2 flex items-center justify-between border-t border-[#8E5D2D]/25 pt-1.5">
              <dt className="font-semibold text-[#4B2912]">{extraRow.label}</dt>
              <dd
                className={`font-mono font-bold tabular-nums ${
                  extraRow.accentClass || 'text-[#2B5D17]'
                }`}
              >
                {extraRow.value}
              </dd>
            </div>
          )}
        </dl>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="mt-3 inline-flex cursor-pointer items-center justify-between rounded border border-[#5B3A18]/45 bg-[#243823] px-3 py-1.5 text-xs font-semibold text-[#F4E6C5] transition-colors hover:bg-[#314D2F]"
      >
        <span>Open Catalog</span>
        <ArrowRight className="h-3.5 w-3.5 text-[#D9BD83]" />
      </button>
    </div>
  );
}

export function AuditDashboardView({ t, onNavigateSection }: AuditDashboardViewProps) {
  const db = useDatabase();
  const { metrics } = db;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  function handleExport() {
    const json = db.exportAuditBundle();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `homeland-forge-audit-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadSourceFile(entityType: EntityType, filename: string) {
    const json = db.exportSourceJsonFile(entityType);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const result = await db.importAuditBundle(String(reader.result || ''));
      setImportFeedback(
        result.ok
          ? 'Backup restaurado no servidor e no espelho do navegador (IndexedDB).'
          : result.error || 'Import failed.',
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="forest-scroll flex h-full flex-col gap-3.5 overflow-y-auto pr-1">
      {/* Ornate Section Heading & Quick Workflows */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9BD83]/25 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[#D9BD83]" aria-hidden="true">❧</span>
          <h2 className="font-display-book text-xl font-bold text-[#F5E6C4] sm:text-2xl">
            {t.nav.dashboard}
          </h2>
          <span className="text-[#D9BD83]" aria-hidden="true">❧</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateSection('items', 'needs_attention')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#F0D99C]/70 bg-gradient-to-b from-[#DFC384] to-[#C29C52] px-3 py-1.5 text-xs font-bold text-[#221307] shadow-xs transition-all hover:brightness-105"
          >
            <span>{t.dashboard.reviewPendingBtn}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('recipes', 'broken_refs')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#C58E72]/70 bg-[#2C1814]/85 px-3 py-1.5 text-xs font-semibold text-[#F4DED6] transition-colors hover:bg-[#3F211B]"
          >
            <Link2Off className="h-3.5 w-3.5 text-[#E89B84]" />
            <span>{t.dashboard.fixBrokenRefsBtn}</span>
            <span className="font-mono tabular-nums text-[#E89B84]">
              ({metrics.brokenIngredientRefsCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('pending')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#D9BD83]/45 bg-[#122015]/85 px-3 py-1.5 text-xs font-semibold text-[#F0EBDD] transition-colors hover:bg-[#1E3323]"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-[#D9BD83]" />
            <span>{t.dashboard.viewPendingQueueBtn}</span>
            <span className="font-mono tabular-nums text-[#D9BD83]">
              ({metrics.pendingIssuesCount})
            </span>
          </button>
        </div>
      </div>

      {/* Per-Entity Parchment Breakdown Cards */}
      <div className="grid gap-3 md:grid-cols-3">
        <EntitySummaryCard
          title={t.dashboard.sectionItems}
          metrics={metrics.items}
          t={t}
          onOpen={() => onNavigateSection('items')}
        />
        <EntitySummaryCard
          title={t.dashboard.sectionRecipes}
          metrics={metrics.recipes}
          t={t}
          onOpen={() => onNavigateSection('recipes')}
          extraRow={{
            label: t.dashboard.optimizerEligible,
            value: metrics.recipes.optimizerEligible ?? 0,
            accentClass: 'text-[#2B5D17]',
          }}
        />
        <EntitySummaryCard
          title={t.dashboard.sectionFacilities}
          metrics={metrics.facilities}
          t={t}
          onOpen={() => onNavigateSection('facilities')}
        />
      </div>

      {/* Source Preservation & Backup Panel */}
      <div className="rounded-md border border-[#8E5D2D]/55 bg-[#122015]/80 p-3.5 text-[#EFE7D1]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#D9BD83]">
              <ShieldCheck className="h-4 w-4" />
              <span>{t.dashboard.sourcePreservationTitle}</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#D8D3C2]">
              {t.dashboard.sourcePreservationBody}
            </p>
            <p className="font-mono text-[10px] tabular-nums text-[#B7B9A7]">
              Baseline: v{db.baseline?.datasetVersion || '1.5.1'} ({db.baseline?.generatedDate}) ·
              Audit rev #{db.overlay.auditVersion} · History: {db.overlay.history.length} ·
              Optimizer Eligible Recipes: {metrics.recipes.optimizerEligible ?? 0}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#D9BD83]/45 bg-[#1C2D1F] px-3 py-1.5 text-xs font-medium text-[#F0EBDD] hover:bg-[#273E2B]"
            >
              <Download className="h-3.5 w-3.5 text-[#A9B99A]" />
              <span>{t.actions.exportJson}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#D9BD83]/45 bg-[#1C2D1F] px-3 py-1.5 text-xs font-medium text-[#F0EBDD] hover:bg-[#273E2B]"
            >
              <Upload className="h-3.5 w-3.5 text-[#D9BD83]" />
              <span>{t.actions.importJson}</span>
            </button>

            {!confirmResetOpen ? (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#C58E72]/50 bg-[#2C1814] px-3 py-1.5 text-xs font-medium text-[#E8A793] hover:bg-[#3B201A]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.actions.resetBaseline}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded border border-[#C58E72]/60 bg-[#18221C] px-2.5 py-1 text-xs">
                <span className="text-[#F0EBDD]">{t.common.confirmReset}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await db.resetToBaseline();
                    setConfirmResetOpen(false);
                  }}
                  className="cursor-pointer rounded bg-[#C58E72] px-2 py-0.5 font-semibold text-[#18221C]"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="cursor-pointer text-[#B7B9A7] hover:text-[#F0EBDD]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Direct Source JSON Exports to commit permanently into project code */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#D9BD83]/15 pt-2.5">
          <div className="text-[11px] text-[#C6BEA6]">
            <span className="font-semibold text-[#EAD8B2]">
              Baixar JSONs prontos para o código:
            </span>{' '}
            substitua estes arquivos na raiz do projeto (ou envie aqui no chat) para fixar para todos os computadores.
            {db.browserMirrorSynced && (
              <span className="ml-2 inline-flex items-center gap-1 rounded bg-[#213B1C] px-1.5 py-0.5 font-mono text-[10px] text-[#B7E39F]">
                ● IndexedDB ativo
              </span>
            )}
            {db.browserMirrorRestoredAt && (
              <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-[#3A2B12] px-1.5 py-0.5 font-mono text-[10px] text-[#F4D58D]">
                ↻ Restaurado do navegador
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['item', 'items.json'],
                ['recipe', 'recipes.json'],
                ['facility', 'facilities.json'],
                ['event', 'events.json'],
              ] as Array<[EntityType, string]>
            ).map(([entity, fn]) => (
              <button
                key={fn}
                type="button"
                onClick={() => handleDownloadSourceFile(entity, fn)}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D9BD83]/35 bg-[#152418] px-2 py-1 font-mono text-[11px] text-[#EAD8B2] transition-colors hover:border-[#D9BD83]/70 hover:bg-[#223926]"
              >
                <Download className="h-3 w-3 text-[#D9BD83]" />
                <span>{fn}</span>
              </button>
            ))}
          </div>
        </div>

        {importFeedback && <p className="mt-1.5 text-xs text-[#D9BD83]">{importFeedback}</p>}
      </div>
    </div>
  );
}
