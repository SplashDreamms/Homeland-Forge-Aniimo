import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Package,
  Play,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { CatalogAdaptResult } from '../../optimizer/catalogAdapter';
import { takesTurns } from '../../optimizer/exact';
import type { FacilityTierConfig } from '../../optimizer/facilityConfig';
import { baseItemName, type ProductionItem } from '../../optimizer/models';
import { formatTime } from '../../optimizer/optimizer';
import type {
  JsGoalResult,
  JsProductionPlan,
  PipelineProgressEvent,
  RankReportItem,
} from '../../optimizer/preparedInput';
import type { ImprovementCandidate } from '../../optimizer/solverClient';
import { allocateTurnFacilities } from '../../optimizer/turnJobs';
import type { PlannerTranslationBundle } from '../../i18n/plannerTranslations';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import { CoverageDiagrams } from './CoverageDiagrams';
import { PlannerCalculatingOverlay } from '../review/PlannerCalculatingOverlay';
import type { LanguageCode, ObjectiveId } from '../../i18n/translations';
import {
  formatItemDisplayName,
  formatNumberRate,
  RATE_UNIT_MULTIPLIER,
  type RateUnit,
} from './plannerTypes';

export interface ForcedItemSummaryRow {
  itemId: string;
  label: string;
  iconUrl: string | null;
  quantity: number;
  ratePerSec: number;
  goalSeconds: number | null;
  firstBatchSeconds: number | null;
}

interface PlannerResultsPanelProps {
  language?: LanguageCode;
  objective: ObjectiveId;
  forcedItemSummaries: ForcedItemSummaryRow[];
  goalTarget?: number;
  goalCurrent?: number;
  plan: JsProductionPlan | null;
  goalResult: JsGoalResult | null;
  isSolving: boolean;
  progress: PipelineProgressEvent | null;
  solveError: string | null;
  facilitiesInput: Record<string, FacilityTierConfig[]>;
  items: ProductionItem[];
  catalogAudit: CatalogAdaptResult;
  rateUnit: RateUnit;
  onChangeRateUnit: (u: RateUnit) => void;
  unlockedPlots: number;
  onChangeUnlockedPlots: (n: number) => void;
  improvementCandidates: ImprovementCandidate[];
  rankReports: RankReportItem[];
  isRanking: boolean;
  rankMeasure: string;
  onRunImprovements: () => void;
  t: PlannerTranslationBundle;
}

type ResultsTab = 'overview' | 'materials' | 'layouts' | 'diagnostics';

export function PlannerResultsPanel({
  language = 'pt-BR',
  objective,
  forcedItemSummaries,
  goalTarget = 0,
  goalCurrent = 0,
  plan,
  goalResult,
  isSolving,
  progress,
  solveError,
  facilitiesInput,
  items,
  catalogAudit,
  rateUnit,
  onChangeRateUnit,
  unlockedPlots,
  onChangeUnlockedPlots,
  improvementCandidates,
  rankReports,
  isRanking,
  rankMeasure,
  onRunImprovements,
  t,
}: PlannerResultsPanelProps) {
  const [activeTab, setActiveTab] = useState<ResultsTab>('overview');
  const [showIdleRows, setShowIdleRows] = useState(false);
  const { displayNames } = catalogAudit;
  const facilityNames = MACHINE_PLANNER_TRANSLATIONS[language].facilities;
  const getFacilityLabel = (fac: string) => facilityNames[fac] ?? fac;

  const unitSuffix =
    rateUnit === 'second'
      ? t.units.perSecond
      : rateUnit === 'minute'
        ? t.units.perMinute
        : rateUnit === 'hour'
          ? t.units.perHour
          : t.units.perDay;

  const totalOwnedMachines = useMemo(() => {
    let total = 0;
    for (const tiers of Object.values(facilitiesInput)) {
      for (const tier of tiers) total += tier.count ?? 0;
    }
    return total;
  }, [facilitiesInput]);

  const activeMachines = useMemo(() => {
    if (!plan) return 0;
    return plan.coin_items
      .filter((s) => s.status === 'producing')
      .reduce((sum, s) => sum + (s.busy_units ?? s.facility_count), 0);
  }, [plan]);

  const turnAllocations = useMemo(() => {
    if (!plan) return new Map();
    const ownedFor = (fac: string) =>
      (facilitiesInput[fac] ?? []).reduce((s, tier) => s + (tier.count ?? 0), 0);
    return allocateTurnFacilities(
      plan.coin_items.map((s) => ({ ...s, status: s.status as any })),
      ownedFor,
      (step) => {
        if (step.status !== 'producing' || !step.item_name) return false;
        if (step.reason.includes('takes turns')) return true;
        const found = items.find((i) => i.name === step.item_name);
        return found ? takesTurns(found) : false;
      },
    );
  }, [plan, facilitiesInput, items]);

  const consumedIngredients = useMemo(() => {
    if (!plan) return [];
    const consumption = new Map<string, number>();
    for (const step of plan.coin_items) {
      if (step.status !== 'producing' || !step.item_name || !step.cycle_time || step.cycle_time <= 0) {
        continue;
      }
      const recipe =
        items.find(
          (i) => i.name === step.item_name && i.facility === step.facility,
        ) ?? items.find((i) => baseItemName(i.name) === baseItemName(step.item_name!));
      if (!recipe?.raw_materials || !recipe?.required_amount) continue;
      const busy = step.busy_units ?? step.facility_count;
      const rate = busy / step.cycle_time;
      for (let i = 0; i < recipe.raw_materials.length; i++) {
        const mat = recipe.raw_materials[i];
        const qty = recipe.required_amount[i] ?? 0;
        if (qty > 0) {
          consumption.set(mat, (consumption.get(mat) ?? 0) + rate * qty);
        }
      }
    }
    return [...consumption.entries()].sort((a, b) => b[1] - a[1]);
  }, [plan, items]);

  const rankRows = useMemo(() => {
    const baseReport = rankReports.find((r) => r.index === -1);
    const baseVal = baseReport?.top ?? null;
    if (baseVal == null) return [];

    const lowerIsBetter = rankMeasure === 'level_up';
    const byIndex = new Map<number, RankReportItem>();
    for (const r of rankReports) {
      if (r.index >= 0) byIndex.set(r.index, r);
    }

    // Group sequential upgrades like "Ecological Module Lv.1, 2, 3" so only the smallest step hitting max gain is kept
    const grouped = new Map<
      string,
      {
        candidate: ImprovementCandidate;
        report: RankReportItem;
        delta: number;
        pct: number;
      }
    >();
    const singles: Array<{
      candidate: ImprovementCandidate;
      report: RankReportItem;
      delta: number;
      pct: number;
    }> = [];

    for (let i = 0; i < improvementCandidates.length; i++) {
      const rep = byIndex.get(i);
      const cand = improvementCandidates[i];
      if (!rep || rep.top == null) continue;
      const rawDelta = lowerIsBetter ? baseVal - rep.top : rep.top - baseVal;
      const pct = baseVal > 0 ? (rawDelta / baseVal) * 100 : 0;
      if (pct <= 0.05) continue;

      const entry = { candidate: cand, report: rep, delta: rawDelta, pct };
      if (!cand.group) {
        singles.push(entry);
      } else {
        const existing = grouped.get(cand.group);
        if (!existing || entry.pct > existing.pct + 0.01) {
          grouped.set(cand.group, entry);
        }
      }
    }

    return [...singles, ...grouped.values()].sort((a, b) => b.pct - a.pct);
  }, [improvementCandidates, rankReports, rankMeasure]);

  if (isSolving && !plan) {
    return (
      <PlannerCalculatingOverlay
        variant="forest-inline"
        language={language}
        title={t.nav.calculating}
      />
    );
  }

  if (solveError) {
    return (
      <div className="flex-1 p-6">
        <div className="rounded border border-[#C58E72]/50 bg-[#2C1814] p-5 text-[#F0EBDD]">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F3B09A]">
            <ShieldAlert className="h-5 w-5" />
            <span>{t.results.solverErrorTitle}</span>
          </div>
          <p className="mt-2 text-xs text-[#F0EBDD]/90">{solveError}</p>
        </div>
      </div>
    );
  }

  if (!plan || !plan.success) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <h3 className="font-display-book text-2xl font-bold text-[#D9BD83]">
          {plan?.error ? t.optimality.heuristicTitle : t.optimality.emptyTitle}
        </h3>
        <p className="mt-2 max-w-lg text-sm text-[#B7B9A7]">
          {plan?.error ?? t.optimality.emptyDesc}
        </p>
        {plan?.fallback_reason && (
          <p className="mt-2 font-mono text-xs text-[#C58E72]">{plan.fallback_reason}</p>
        )}
      </div>
    );
  }

  const mode = plan.solver_mode ?? (plan.proven_optimal ? 'exact_proven' : 'heuristic_backup');
  const bannerStyle =
    mode === 'exact_proven'
      ? {
          wrap: 'border-[#7AA85B]/45 bg-[#1B2C1E]',
          title: 'text-[#BBE299]',
          Icon: CheckCircle2,
          headline: t.optimality.provenTitle,
          desc: t.optimality.provenDesc,
        }
      : mode === 'exact_time_limited'
        ? {
            wrap: 'border-[#D9BD83]/50 bg-[#2B2516]',
            title: 'text-[#F5CF6B]',
            Icon: Clock,
            headline: t.optimality.timeLimitedTitle,
            desc: t.optimality.timeLimitedDesc,
          }
        : {
            wrap: 'border-[#C58E72]/50 bg-[#2C1C18]',
            title: 'text-[#F3B09A]',
            Icon: AlertTriangle,
            headline: t.optimality.heuristicTitle,
            desc: t.optimality.heuristicDesc,
          };

  const StatusIcon = bannerStyle.Icon;

  return (
    <div className="relative min-w-0 flex-1 space-y-6 p-4 sm:p-6">
      <AnimatePresence>
        {isSolving && (
          <motion.div
            key="planner-solving-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-40 flex items-center justify-center p-4 backdrop-blur-[4px]"
          >
            <div className="w-full max-w-md">
              <PlannerCalculatingOverlay
                variant="forest-inline"
                language={language}
                title={t.nav.calculating}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* 1. Strict Optimality Honesty Banner + Unit Switcher */}
      <div className={`rounded border p-4 ${bannerStyle.wrap}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className={`flex items-center gap-2 text-sm font-bold ${bannerStyle.title}`}>
              <StatusIcon className="h-4 w-4 shrink-0" />
              <span>{bannerStyle.headline}</span>
            </div>
            <p className="text-xs leading-relaxed text-[#F0EBDD]/85">{bannerStyle.desc}</p>
            {plan.fallback_reason && (
              <p className="font-mono text-[11px] text-[#F3B09A]">
                Detail: {plan.fallback_reason}
              </p>
            )}
            {mode === 'exact_time_limited' && plan.upper_bound != null && (
              <p className="font-mono text-[11px] tabular-nums text-[#F5CF6B]">
                {t.optimality.upperBoundLabel}: {formatNumberRate(plan.upper_bound, rateUnit)}{' '}
                {unitSuffix}
              </p>
            )}
            {plan.step_proofs && plan.step_proofs.length > 0 && (
              <details className="pt-1 text-[11px] text-[#B7B9A7]">
                <summary className="cursor-pointer font-semibold text-[#F0EBDD] select-none hover:text-[#D9BD83]">
                  {t.optimality.stepProofsLabel} ({plan.step_proofs.length})
                </summary>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono">
                  {plan.step_proofs.map((sp, idx) => (
                    <span key={idx}>
                      {sp.step}: {sp.status}
                    </span>
                  ))}
                </div>
              </details>
            )}
          </div>

          <div className="flex w-full shrink-0 items-center gap-1 rounded border border-[#829477]/30 bg-[#111914] p-1 md:w-auto">
            {(['second', 'minute', 'hour', 'day'] as const).map((u) => {
              const active = rateUnit === u;
              return (
                <motion.button
                  key={u}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  transition={{ duration: 0.12 }}
                  onClick={() => onChangeRateUnit(u)}
                  className={`relative min-h-[40px] flex-1 cursor-pointer rounded px-2.5 py-1 font-mono text-xs transition-colors md:min-h-0 md:flex-initial ${
                    active ? 'font-bold text-[#18221C]' : 'text-[#B7B9A7] hover:text-[#F0EBDD]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="planner-rate-unit-pill"
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded bg-[#D9BD83]"
                    />
                  )}
                  <span className="relative z-10">
                    {u === 'second'
                      ? t.units.perSecond
                      : u === 'minute'
                        ? t.units.perMinute
                        : u === 'hour'
                          ? t.units.perHour
                          : t.units.perDay}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Top 4-Column Objective-Tailored KPI Strip */}
      {(() => {
        const producingCount = plan.coin_items.filter((s) => s.status === 'producing').length;
        const remainingCoins = Math.max(0, goalTarget - goalCurrent);
        const currencyLabel = t.objectiveBar.coinCurrencyLabel;

        const machinesCard = (
          <div className="rounded border border-[#829477]/25 bg-[#18221C] px-4 py-3">
            <div className="text-[11px] text-[#B7B9A7]">{t.results.machinesUsed}</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F0EBDD]">
              {activeMachines % 1 === 0 ? activeMachines : activeMachines.toFixed(1)}
              <span className="ml-1 text-xs font-normal text-[#B7B9A7]">
                / {totalOwnedMachines}
              </span>
            </div>
          </div>
        );

        const activeRecipesCard = (
          <div className="rounded border border-[#829477]/25 bg-[#18221C] px-4 py-3">
            <div className="text-[11px] text-[#B7B9A7]">{t.results.activeRecipes}</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F0EBDD]">
              {producingCount}
              <span className="ml-1.5 text-xs font-normal text-[#B7B9A7]">
                {t.results.soldStreamsSuffix(plan.income_streams.length)}
              </span>
            </div>
          </div>
        );

        const coinRateCard = (label: string, accent = true) => (
          <div className="rounded border border-[#829477]/25 bg-[#18221C] px-4 py-3">
            <div className="text-[11px] text-[#B7B9A7]">{label}</div>
            <div
              className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                accent ? 'text-[#D9BD83]' : 'text-[#F0EBDD]'
              }`}
            >
              {formatNumberRate(plan.rate_per_second, rateUnit)}
              <span className="ml-1 text-xs font-normal text-[#B7B9A7]">
                {currencyLabel} {unitSuffix}
              </span>
            </div>
          </div>
        );

        const goalEtaCard = (
          <div className="rounded border border-[#829477]/25 bg-[#18221C] px-4 py-3">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#B7B9A7]">
              <span>{t.results.goalEta}</span>
              {remainingCoins > 0 && (
                <span className="font-mono tabular-nums text-[#829477]">
                  {t.objectiveBar.coinsRemainingLabel(remainingCoins.toLocaleString())}
                </span>
              )}
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F0EBDD]">
              {goalResult?.success
                ? goalResult.total_time_seconds <= 0
                  ? t.results.goalReady
                  : goalResult.total_time_formatted
                : '—'}
            </div>
          </div>
        );

        if (objective === 'upgrade_motorhome') {
          return (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded border border-[#829477]/25 bg-[#18221C] px-4 py-3">
                <div className="text-[11px] text-[#B7B9A7]">{t.results.levelUpEta}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#D9BD83]">
                  {plan.level_up
                    ? formatTime(plan.level_up.seconds)
                    : plan.level_up_note === 'unreachable'
                      ? t.results.statusBlocked
                      : t.objectiveBar.alreadyStockedLabel}
                </div>
              </div>
              {coinRateCard(t.objectiveBar.coinRateLabel, false)}
              {machinesCard}
              {activeRecipesCard}
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {coinRateCard(t.results.primaryRate, true)}
            {goalEtaCard}
            {machinesCard}
            {activeRecipesCard}
          </div>
        );
      })()}

      {/* Season points summary strip (when active) */}
      {plan.season_points != null && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-[#829477]/20 py-2.5 text-xs">
          <div className="flex items-baseline gap-2">
            <span className="text-[#B7B9A7]">{t.priorities.season_points}:</span>
            <span className="font-mono font-semibold tabular-nums text-[#BBE299]">
              {formatNumberRate(plan.season_points, rateUnit)} {unitSuffix}
            </span>
          </div>
        </div>
      )}

      {/* 3. Streamlined 4-Tab Bar */}
      <nav className="flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-[#829477]/25 pb-2 md:flex-wrap">
        {(
          [
            ['overview', t.tabs.overview],
            ['materials', t.tabs.materials],
            ['layouts', t.tabs.layouts],
            ['diagnostics', t.tabs.diagnostics],
          ] as Array<[ResultsTab, string]>
        ).map(([id, label]) => {
          const active = activeTab === id;
          return (
            <motion.button
              key={id}
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.13 }}
              onClick={() => setActiveTab(id)}
              className={`relative min-h-[44px] shrink-0 cursor-pointer rounded px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors md:min-h-0 ${
                active
                  ? 'text-[#18221C]'
                  : 'text-[#B7B9A7] hover:bg-[#202D24] hover:text-[#F0EBDD]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="planner-results-tab-pill"
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded bg-[#D9BD83] shadow-xs"
                />
              )}
              <span className="relative z-10">{label}</span>
            </motion.button>
          );
        })}
      </nav>

      {/* TAB 1: PLAN & ALLOCATION */}
      {activeTab === 'overview' && (
        <div className="hf-subtle-reveal space-y-6">
          {/* Multi-Item Specific Targets Summary inside Overview (icon + name + quantity, no facility) */}
          {forcedItemSummaries.length > 0 && (
            <section className="rounded border border-[#D9BD83]/45 bg-[#18221C] p-4 space-y-3">
              <div>
                <div className="text-[11px] font-medium text-[#B7B9A7]">
                  {t.objectiveBar.craftTargetCardTitle}
                </div>
                <div className="mt-0.5 text-[11px] text-[#829477]">
                  {t.objectiveBar.forcedItemActiveNote}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {forcedItemSummaries.map((entry) => (
                  <div
                    key={entry.itemId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#829477]/25 bg-[#141D17] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {entry.iconUrl ? (
                        <img
                          src={entry.iconUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-7 w-7 shrink-0 rounded object-contain"
                        />
                      ) : (
                        <Package className="h-5 w-5 shrink-0 text-[#829477]" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-display-book text-base font-bold text-[#D9BD83]">
                          {entry.label}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-[#B7B9A7]">
                          {entry.quantity}x
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums">
                      {entry.ratePerSec > 1e-9 ? (
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-[#BBE299]">
                            {formatNumberRate(entry.ratePerSec, rateUnit)} {unitSuffix}
                          </div>
                          {entry.goalSeconds != null && (
                            <div className="text-[11px] text-[#D9BD83]">
                              {t.objectiveBar.craftEtaLabel} ({entry.quantity}x):{' '}
                              {entry.goalSeconds <= 0 ? t.results.goalReady : formatTime(entry.goalSeconds)}
                            </div>
                          )}
                          {entry.firstBatchSeconds != null && (
                            <div className="text-[11px] text-[#B7B9A7]">
                              {t.objectiveBar.craftFirstBatchLabel}: {formatTime(entry.firstBatchSeconds)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#F3B09A]">{t.objectiveBar.craftUnreachableLabel}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Upgrade Progress right inside Overview when objective is Upgrade Motorhome */}
          {objective === 'upgrade_motorhome' && plan.level_up && (
            <section className="rounded border border-[#D9BD83]/40 bg-[#18221C] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display-book text-lg font-bold text-[#D9BD83]">
                  {t.results.levelUpReportTitle}
                </h3>
                <span className="font-mono text-sm font-bold tabular-nums text-[#BBE299]">
                  {t.results.levelUpEta}: {formatTime(plan.level_up.seconds)}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {plan.level_up.requirements.map((req) => (
                  <div
                    key={req.name}
                    className="flex items-center justify-between gap-2 rounded border border-[#829477]/20 bg-[#141D17] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#F0EBDD]">
                      {formatItemDisplayName(req.name, displayNames, language)}
                    </span>
                    <span className="font-mono tabular-nums text-[#B7B9A7]">
                      {req.have.toLocaleString()} / {req.need.toLocaleString()} ·{' '}
                      <strong className="text-[#D9BD83]">
                        {req.seconds != null ? formatTime(req.seconds) : t.results.statusBlocked}
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Facility Assignment Table (Active Producing by default; Idle/Locked collapsed) */}
          {(() => {
            const producingSteps = plan.coin_items.filter((s) => s.status === 'producing');
            const inactiveSteps = plan.coin_items.filter((s) => s.status !== 'producing');
            const visibleSteps = showIdleRows ? plan.coin_items : producingSteps;
            return (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display-book text-xl font-bold text-[#D9BD83]">
                    {t.results.facilityAllocationTitle}
                  </h3>
                  {inactiveSteps.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowIdleRows((v) => !v)}
                      className="cursor-pointer rounded border border-[#829477]/30 px-2.5 py-1 text-[11px] font-medium text-[#B7B9A7] transition-colors hover:border-[#D9BD83]/60 hover:text-[#F0EBDD]"
                    >
                      {showIdleRows
                        ? t.results.hideIdleToggle
                        : `${t.results.showIdleToggle} (${inactiveSteps.length})`}
                    </button>
                  )}
                </div>
                {/* Mobile Cards (< 768px) */}
                <div className="space-y-2.5 md:hidden">
                  {visibleSteps.map((step, idx) => {
                    const statusLabel =
                      step.status === 'producing'
                        ? t.results.statusProducing
                        : step.status === 'idle'
                          ? t.results.statusIdle
                          : t.results.statusNothing;
                    const statusColor =
                      step.status === 'producing'
                        ? 'text-[#BBE299]'
                        : step.status === 'idle'
                          ? 'text-[#B7B9A7]'
                          : 'text-[#C58E72]';
                    return (
                      <div
                        key={idx}
                        className="rounded border border-[#829477]/25 bg-[#18221C] p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] text-[#B7B9A7]">
                              {getFacilityLabel(step.facility)}
                            </div>
                            <div className="truncate font-semibold text-[#D9BD83]">
                              {formatItemDisplayName(step.item_name, displayNames, language)}
                            </div>
                          </div>
                          <span className={`shrink-0 text-[11px] font-semibold ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-[#F0EBDD]">
                          <span>
                            {t.results.colUnits}:{' '}
                            {step.busy_units != null && Math.abs(step.busy_units - step.facility_count) > 0.02
                              ? `${step.busy_units.toFixed(2)} / ${step.facility_count}`
                              : step.facility_count}
                          </span>
                          <span>
                            {t.results.colCycle}:{' '}
                            {step.cycle_time != null ? formatTime(step.cycle_time) : '—'}
                          </span>
                        </div>
                        {(step.reason || step.aniimo) && (
                          <div className="mt-1.5 text-[11px] text-[#B7B9A7]">
                            {step.reason}
                            {step.aniimo && (
                              <span className="ml-1 font-mono text-[#D9BD83]">
                                · {t.abilities[step.aniimo.ability] ?? step.aniimo.ability} Lv.
                                {step.aniimo.level}
                                {step.aniimo.personality_bonus ? ' (+20%)' : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= 768px) */}
                <div className="hidden overflow-x-auto rounded border border-[#829477]/25 bg-[#18221C] md:block">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#829477]/25 bg-[#141D17] text-[11px] text-[#B7B9A7]">
                        <th className="px-3 py-2.5 font-semibold">{t.results.colFacility}</th>
                        <th className="px-3 py-2.5 font-semibold">{t.results.colRecipe}</th>
                        <th className="px-3 py-2.5 text-right font-semibold">{t.results.colUnits}</th>
                        <th className="px-3 py-2.5 text-right font-semibold">{t.results.colCycle}</th>
                        <th className="px-3 py-2.5 font-semibold">{t.results.colStatus}</th>
                        <th className="px-3 py-2.5 font-semibold">{t.results.colNotes}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#829477]/15">
                      {visibleSteps.map((step, idx) => {
                        const statusLabel =
                          step.status === 'producing'
                            ? t.results.statusProducing
                            : step.status === 'idle'
                              ? t.results.statusIdle
                              : t.results.statusNothing;
                        const statusColor =
                          step.status === 'producing'
                            ? 'text-[#BBE299]'
                            : step.status === 'idle'
                              ? 'text-[#B7B9A7]'
                              : 'text-[#C58E72]';
                        return (
                          <tr key={idx} className="hover:bg-[#202D24]/70">
                            <td className="px-3 py-2.5 font-medium text-[#F0EBDD]">
                              {getFacilityLabel(step.facility)}
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-[#D9BD83]">
                              {formatItemDisplayName(step.item_name, displayNames, language)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#F0EBDD]">
                              {step.busy_units != null && Math.abs(step.busy_units - step.facility_count) > 0.02
                                ? `${step.busy_units.toFixed(2)} / ${step.facility_count}`
                                : step.facility_count}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#B7B9A7]">
                              {step.cycle_time != null ? formatTime(step.cycle_time) : '—'}
                            </td>
                            <td className={`px-3 py-2.5 font-medium ${statusColor}`}>
                              {statusLabel}
                            </td>
                            <td className="px-3 py-2.5 text-[#B7B9A7]">
                              {step.reason}
                              {step.aniimo && (
                                <span className="ml-1.5 font-mono text-[11px] text-[#D9BD83]">
                                  · {t.abilities[step.aniimo.ability] ?? step.aniimo.ability} Lv.{step.aniimo.level}
                                  {step.aniimo.personality_bonus ? ' (+20%)' : ''}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })()}

          {/* Turn-Taking Physical Machine Slots */}
          {turnAllocations.size > 0 && (
            <section className="space-y-3">
              <h3 className="font-display-book text-xl font-bold text-[#D9BD83]">
                {t.results.turnSlotsTitle}
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {[...turnAllocations.entries()].map(([facility, machines]) => (
                  <div
                    key={facility}
                    className="rounded border border-[#829477]/25 bg-[#18221C] p-3.5 text-xs"
                  >
                    <div className="mb-2 font-semibold text-[#F0EBDD]">
                      {getFacilityLabel(facility)}
                    </div>
                    <div className="space-y-1.5">
                      {machines.map((jobs: any[], mIdx: number) => (
                        <div
                          key={mIdx}
                          className="flex items-center justify-between gap-2 border-b border-[#829477]/15 pb-1 last:border-b-0"
                        >
                          <span className="font-mono text-[#B7B9A7]">
                            {t.results.machineUnit} #{mIdx + 1}
                          </span>
                          <div className="text-right text-[#F0EBDD]">
                            {jobs.length === 0
                              ? t.results.statusIdle
                              : jobs
                                  .map(
                                    (j) =>
                                      `${formatItemDisplayName(j.item, displayNames, language)} (${(j.rate * j.cycle * 100).toFixed(0)}%)`,
                                  )
                                  .join(' + ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Sold Income Streams */}
          <section className="space-y-3">
            <h3 className="font-display-book text-xl font-bold text-[#D9BD83]">
              {t.results.productsTitle}
            </h3>
            {/* Mobile Cards (< 768px) */}
            <div className="space-y-2.5 md:hidden">
              {plan.income_streams.map((stream, idx) => (
                <div
                  key={idx}
                  className="rounded border border-[#829477]/25 bg-[#18221C] p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#F0EBDD]">
                        {formatItemDisplayName(stream.item_name, displayNames, language)}
                      </div>
                      <div className="text-[11px] text-[#B7B9A7]">
                        {getFacilityLabel(stream.facility)}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono font-semibold tabular-nums text-[#D9BD83]">
                      {formatNumberRate(stream.rate_per_second, rateUnit)} {unitSuffix}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-[#B7B9A7]">
                    <span>
                      {t.results.colSellUnit}: {stream.sell_value.toFixed(1)}
                    </span>
                    <span>
                      {t.results.colThroughput}:{' '}
                      {formatNumberRate(stream.units_per_second, rateUnit)} {unitSuffix}
                    </span>
                    <span>
                      {t.results.colFirstHarvest}: {formatTime(stream.lead_time_seconds)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden overflow-x-auto rounded border border-[#829477]/25 bg-[#18221C] md:block">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#829477]/25 bg-[#141D17] text-[11px] text-[#B7B9A7]">
                    <th className="px-3 py-2.5 font-semibold">{t.results.colItem}</th>
                    <th className="px-3 py-2.5 font-semibold">{t.results.colFacility}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      {t.results.colSellUnit}
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      {t.results.colThroughput}
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      {t.results.colRevenue}
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      {t.results.colFirstHarvest}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#829477]/15">
                  {plan.income_streams.map((stream, idx) => (
                    <tr key={idx} className="hover:bg-[#202D24]/70">
                      <td className="px-3 py-2.5 font-semibold text-[#F0EBDD]">
                        {formatItemDisplayName(stream.item_name, displayNames, language)}
                      </td>
                      <td className="px-3 py-2.5 text-[#B7B9A7]">
                        {getFacilityLabel(stream.facility)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#F0EBDD]">
                        {stream.sell_value.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#F0EBDD]">
                        {formatNumberRate(stream.units_per_second, rateUnit)} {unitSuffix}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-[#D9BD83]">
                        {formatNumberRate(stream.rate_per_second, rateUnit)} {unitSuffix}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#B7B9A7]">
                        {formatTime(stream.lead_time_seconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Surpluses & Byproducts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
              <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                {t.results.byproductsTitle}
              </h4>
              {plan.byproduct_rates.length === 0 ? (
                <p className="mt-2 text-xs text-[#B7B9A7]">{t.results.noByproducts}</p>
              ) : (
                <div className="mt-2.5 space-y-1.5 text-xs">
                  {plan.byproduct_rates.map(([name, unitsPerSec]) => (
                    <div
                      key={name}
                      className="flex items-center justify-between border-b border-[#829477]/15 pb-1 last:border-b-0"
                    >
                      <span className="text-[#F0EBDD]">
                        {formatItemDisplayName(name, displayNames, language)}
                      </span>
                      <span className="font-mono tabular-nums text-[#BBE299]">
                        {formatNumberRate(unitsPerSec, rateUnit)} {unitSuffix}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
              <h4 className="font-display-book text-lg font-bold text-[#D9BD83]">
                {t.results.surplusesTitle}
              </h4>
              <div className="mt-2.5 max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {(plan.net_rates ?? [])
                  .filter(([, rate]) => rate > 1e-6)
                  .map(([name, rate]) => (
                    <div
                      key={name}
                      className="flex items-center justify-between border-b border-[#829477]/15 pb-1 last:border-b-0"
                    >
                      <span className="text-[#F0EBDD]">
                        {formatItemDisplayName(name, displayNames, language)}
                      </span>
                      <span className="font-mono tabular-nums text-[#BBE299]">
                        +{formatNumberRate(rate, rateUnit)} {unitSuffix}
                      </span>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: MATERIALS, SEEDS & CREW */}
      {activeTab === 'materials' && (
        <div className="hf-subtle-reveal space-y-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Seed Requirements */}
            <section className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
              <h3 className="font-display-book text-lg font-bold text-[#D9BD83]">
                {t.results.seedsTitle}
              </h3>
              {!goalResult?.success || goalResult.seed_requirements.length === 0 ? (
                <p className="mt-2 text-xs text-[#B7B9A7]">{t.results.noSeedsRequired}</p>
              ) : (
                <div className="mt-3 space-y-1.5 text-xs">
                  {goalResult.seed_requirements.map((sr, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between border-b border-[#829477]/15 pb-1.5 last:border-b-0"
                    >
                      <div>
                        <span className="font-semibold text-[#F0EBDD]">
                          {formatItemDisplayName(sr.item_name, displayNames, language)}
                        </span>
                        <span className="ml-1.5 text-[#B7B9A7]">
                          ({getFacilityLabel(sr.facility)})
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-[#D9BD83]">
                        {sr.total_seeds.toLocaleString()} {t.results.seedsUnit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Consumed Intermediate Ingredients */}
            <section className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
              <h3 className="font-display-book text-lg font-bold text-[#D9BD83]">
                {t.results.ingredientsTitle}
              </h3>
              {consumedIngredients.length === 0 ? (
                <p className="mt-2 text-xs text-[#B7B9A7]">{t.results.noIngredientsRequired}</p>
              ) : (
                <div className="mt-3 space-y-1.5 text-xs">
                  {consumedIngredients.map(([mat, rate]) => (
                    <div
                      key={mat}
                      className="flex items-center justify-between border-b border-[#829477]/15 pb-1.5 last:border-b-0"
                    >
                      <span className="font-semibold text-[#F0EBDD]">
                        {formatItemDisplayName(mat, displayNames, language)}
                      </span>
                      <span className="font-mono tabular-nums text-[#D9BD83]">
                        {formatNumberRate(rate, rateUnit)} {unitSuffix}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Aniimo Tasks & Environment Staffing */}
          <section className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
            <h3 className="font-display-book text-lg font-bold text-[#D9BD83]">
              {t.results.staffingTitle}
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              {plan.staffing.map(([building, memberIdx, share], idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between border-b border-[#829477]/15 pb-1.5"
                >
                  <span className="font-semibold text-[#F0EBDD]">
                    {getFacilityLabel(building)}
                  </span>
                  <span className="font-mono tabular-nums text-[#D9BD83]">
                    Aniimo #{memberIdx + 1} ({(share * 100).toFixed(0)}% {t.results.dayShareSuffix})
                  </span>
                </div>
              ))}
              {plan.coin_items
                .filter((s) => s.status === 'producing' && s.aniimo_tasks.length > 0)
                .map((s, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-[#829477]/15 pb-1.5 last:border-b-0"
                  >
                    <span className="text-[#F0EBDD]">
                      {getFacilityLabel(s.facility)} →{' '}
                      {formatItemDisplayName(s.item_name, displayNames, language)}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#B7B9A7]">
                      {s.aniimo_tasks
                        .map(
                          (task) =>
                            `${t.abilities[task.ability] ?? task.ability} Lv.${task.level}: ${task.busy.toFixed(2)} ${t.results.unitsWord}`,
                        )
                        .join(' · ')}
                    </span>
                  </div>
                ))}
            </div>
          </section>

          {/* RV Level-Up Timeline */}
          {plan.level_up && (
            <section className="rounded border border-[#D9BD83]/35 bg-[#18221C] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display-book text-lg font-bold text-[#D9BD83]">
                  {t.results.levelUpReportTitle}
                </h3>
                <span className="font-mono text-sm font-bold tabular-nums text-[#BBE299]">
                  {t.results.levelUpEta}: {formatTime(plan.level_up.seconds)}
                </span>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {plan.level_up.requirements.map((req) => (
                  <div
                    key={req.name}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-[#829477]/15 pb-1.5"
                  >
                    <span className="font-semibold text-[#F0EBDD]">
                      {formatItemDisplayName(req.name, displayNames, language)}
                    </span>
                    <span className="font-mono tabular-nums text-[#B7B9A7]">
                      {req.have.toLocaleString()} / {req.need.toLocaleString()} ·{' '}
                      {(req.per_second * RATE_UNIT_MULTIPLIER[rateUnit]).toFixed(2)} {unitSuffix}{' '}
                      ·{' '}
                      <strong className="text-[#D9BD83]">
                        {req.seconds != null ? formatTime(req.seconds) : t.results.statusBlocked}
                      </strong>
                    </span>
                  </div>
                ))}
                {plan.level_up.leftovers.length > 0 && (
                  <div className="pt-2 text-[11px] text-[#BBE299]">
                    {t.results.levelUpLeftovers}:{' '}
                    {plan.level_up.leftovers
                      .map(
                        ([n, amt]) =>
                          `${formatItemDisplayName(n, displayNames, language)} (${Math.round(amt)})`,
                      )
                      .join(', ')}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: 2D COVERAGE & HOMELAND LAYOUT */}
      {activeTab === 'layouts' && (
        <div className="hf-subtle-reveal">
          <CoverageDiagrams
            language={language}
            plan={plan}
            facilitiesInput={facilitiesInput}
            items={items}
            displayNames={displayNames}
            unlockedPlots={unlockedPlots}
            onChangeUnlockedPlots={onChangeUnlockedPlots}
            t={t}
          />
        </div>
      )}

      {/* TAB 4: BOTTLENECKS & RANKED UPGRADES */}
      {activeTab === 'diagnostics' && (
        <div className="hf-subtle-reveal space-y-6">
          <section className="space-y-3">
            <h3 className="font-display-book text-xl font-bold text-[#D9BD83]">
              {t.results.bottlenecksTitle}
            </h3>
            {!plan.bottlenecks || plan.bottlenecks.length === 0 ? (
              <p className="rounded border border-[#829477]/20 bg-[#18221C] px-4 py-3 text-xs text-[#B7B9A7]">
                {t.results.noBottlenecks}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {plan.bottlenecks.map((diag, idx) => (
                  <div
                    key={idx}
                    className={`rounded border p-3.5 text-xs ${
                      diag.severity === 'high'
                        ? 'border-[#C58E72]/45 bg-[#241A16]'
                        : diag.severity === 'medium'
                          ? 'border-[#D9BD83]/40 bg-[#221F16]'
                          : 'border-[#829477]/25 bg-[#18221C]'
                    }`}
                  >
                    <div className="font-semibold text-[#F0EBDD]">{diag.title}</div>
                    <p className="mt-1 text-[#B7B9A7]">{diag.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display-book text-xl font-bold text-[#D9BD83]">
                  {t.results.improvementsTitle}
                </h3>
                <p className="text-xs text-[#B7B9A7]">{t.results.improvementsHint}</p>
              </div>
              <button
                type="button"
                disabled={isRanking || improvementCandidates.length === 0}
                onClick={onRunImprovements}
                className="inline-flex cursor-pointer items-center gap-2 rounded bg-[#D9BD83] px-4 py-2 text-xs font-bold text-[#18221C] transition-colors hover:bg-[#E4C98F] disabled:opacity-50"
              >
                {isRanking ? (
                  <>
                    <Layers className="h-3.5 w-3.5 animate-pulse" />
                    <span>
                      {t.results.runningImprovements} ({Math.max(0, rankReports.length - 1)}/
                      {improvementCandidates.length})
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>
                      {t.results.runImprovementsBtn} ({improvementCandidates.length})
                    </span>
                  </>
                )}
              </button>
            </div>

            {rankRows.length > 0 && (
              <div className="overflow-x-auto rounded border border-[#829477]/25 bg-[#18221C]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#829477]/25 bg-[#141D17] text-[11px] text-[#B7B9A7]">
                      <th className="px-3 py-2.5 font-semibold">{t.results.colChange}</th>
                      <th className="px-3 py-2.5 text-right font-semibold">{t.results.colGain}</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        {t.results.colNewRate}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#829477]/15">
                    {rankRows.slice(0, 20).map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#202D24]/70">
                        <td className="px-3 py-2 font-medium text-[#F0EBDD]">
                          <span className="mr-2 text-[11px] text-[#829477]">
                            {row.candidate.kind}
                          </span>
                          {row.candidate.label}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-[#BBE299]">
                          <TrendingUp className="mr-1 inline h-3 w-3" />+{row.pct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-[#D9BD83]">
                          {row.report.top != null
                            ? rankMeasure === 'level_up'
                              ? formatTime(86400 / row.report.top)
                              : `${formatNumberRate(row.report.top, rateUnit)} ${unitSuffix}`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Collapsible Methodology & Catalog Audit inside Diagnostics */}
          <details className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
            <summary className="cursor-pointer font-display-book text-lg font-bold text-[#D9BD83] select-none">
              {t.results.methodologyTitle}
            </summary>
            <div className="mt-3 space-y-2.5">
              {t.results.methodologySteps.map((st, idx) => (
                <div
                  key={idx}
                  className="rounded border border-[#829477]/20 bg-[#141D17] p-3.5 text-xs"
                >
                  <div className="font-semibold text-[#F0EBDD]">{st.title}</div>
                  <p className="mt-1 leading-relaxed text-[#B7B9A7]">{st.body}</p>
                </div>
              ))}
            </div>
          </details>

          <details className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
            <summary className="cursor-pointer font-display-book text-lg font-bold text-[#D9BD83] select-none">
              {t.results.catalogAuditTitle} · {catalogAudit.stats.activeBaseRecipes} recipes ·{' '}
              {catalogAudit.stats.discrepancyCount} discrepancies
            </summary>
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded border border-[#829477]/20 bg-[#141D17] p-3">
                  <div className="text-[#B7B9A7]">Active Base Recipes</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#F0EBDD]">
                    {catalogAudit.stats.activeBaseRecipes}
                  </div>
                </div>
                <div className="rounded border border-[#829477]/20 bg-[#141D17] p-3">
                  <div className="text-[#B7B9A7]">Verified Overrides</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#BBE299]">
                    {catalogAudit.stats.verifiedOverridesApplied}
                  </div>
                </div>
                <div className="rounded border border-[#829477]/20 bg-[#141D17] p-3">
                  <div className="text-[#B7B9A7]">Discrepancies</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#D9BD83]">
                    {catalogAudit.stats.discrepancyCount}
                  </div>
                </div>
                <div className="rounded border border-[#829477]/20 bg-[#141D17] p-3">
                  <div className="text-[#B7B9A7]">Incomplete Records</div>
                  <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#C58E72]">
                    {catalogAudit.stats.incompleteCount}
                  </div>
                </div>
              </div>

              {catalogAudit.discrepancies.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-[#D9BD83]">
                    {t.results.discrepanciesTitle}
                  </h4>
                  <div className="max-h-72 space-y-2 overflow-y-auto md:hidden">
                    {catalogAudit.discrepancies.map((d, idx) => (
                      <div
                        key={idx}
                        className="rounded border border-[#829477]/20 bg-[#141D17] p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#F0EBDD]">{d.name}</span>
                          <span className="font-mono text-[11px] text-[#B7B9A7]">{d.field}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
                          <span className="text-[#F0EBDD]">v1.5.1: {String(d.catalogValue)}</span>
                          <span className="text-[#D9BD83]">Base: {String(d.baselineValue)}</span>
                          <span className="text-[#BBE299]">{d.resolution}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden max-h-60 overflow-auto rounded border border-[#829477]/25 bg-[#141D17] md:block">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#829477]/20 bg-[#111914] text-[11px] text-[#B7B9A7]">
                          <th className="px-3 py-2">Item / Recipe</th>
                          <th className="px-3 py-2">Field</th>
                          <th className="px-3 py-2 text-right">Catalog v1.5.1</th>
                          <th className="px-3 py-2 text-right">Base Table</th>
                          <th className="px-3 py-2">Active Resolution</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#829477]/15">
                        {catalogAudit.discrepancies.map((d, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 text-[#F0EBDD]">{d.name}</td>
                            <td className="px-3 py-2 font-mono text-[#B7B9A7]">{d.field}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#F0EBDD]">
                              {String(d.catalogValue)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#D9BD83]">
                              {String(d.baselineValue)}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-[#BBE299]">
                              {d.resolution}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {catalogAudit.incompleteRecords.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-[#C58E72]">
                    {t.results.incompleteTitle} ({catalogAudit.incompleteRecords.length})
                  </h4>
                  <div className="max-h-52 overflow-auto rounded border border-[#829477]/25 bg-[#141D17] p-3 text-xs">
                    {catalogAudit.incompleteRecords.slice(0, 40).map((rec, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 border-b border-[#829477]/10 py-1 last:border-b-0"
                      >
                        <span className="text-[#F0EBDD]">
                          {rec.name} ({rec.facility})
                        </span>
                        <span className="text-[#B7B9A7]">{rec.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
