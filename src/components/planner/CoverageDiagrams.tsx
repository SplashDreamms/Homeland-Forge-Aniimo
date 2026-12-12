import { useMemo, useState } from 'react';
import {
  FACILITIES,
  FACILITY_CATEGORY_BY_NAME,
  FACILITY_FOOTPRINTS,
  HOMELAND_PLOTS,
  HOMELAND_PLOT_SIZE,
  type FacilityTierConfig,
} from '../../optimizer/facilityConfig';
import { takesTurns } from '../../optimizer/exact';
import {
  buildHomelandLayout,
  getHomelandPlotCells,
  splitByEnvironmentUnit,
} from '../../optimizer/layout';
import type { ProductionItem } from '../../optimizer/models';
import { allocateTurnFacilities } from '../../optimizer/turnJobs';
import type { JsProductionPlan } from '../../optimizer/preparedInput';
import type { PlannerTranslationBundle } from '../../i18n/plannerTranslations';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import type { LanguageCode } from '../../i18n/translations';
import { formatItemDisplayName } from './plannerTypes';

interface CoverageDiagramsProps {
  language?: LanguageCode;
  plan: JsProductionPlan;
  facilitiesInput: Record<string, FacilityTierConfig[]>;
  items: ProductionItem[];
  displayNames: Record<string, string>;
  unlockedPlots: number;
  onChangeUnlockedPlots: (n: number) => void;
  t: PlannerTranslationBundle;
}

const MODE_COLORS: Record<string, string> = {
  Warm: '#D97706',
  Scorching: '#DC2626',
  Cool: '#38BDF8',
  Freeze: '#2563EB',
  Adequate: '#CA8A04',
};

const FAC_COLORS: Record<string, string> = {
  Farmland: '#9C6B3B',
  Woodland: '#4F8A4B',
  'Tidewhisper Sandcastle': '#5C9BD6',
  'Starfall Hammock': '#7C6FB0',
  'Floral Windmill': '#C06E98',
};

const CAT_COLORS: Record<string, string> = {
  Materials: '#8D8F5A',
  'Aniimo Materials': '#5C9BD6',
  'Materials Processing': '#8A7FC4',
  Environment: '#9AA0A8',
};

const BUILDING_SIZE: Record<string, number> = {
  'Heat Furnace': 1,
  'Cooling Unit': 2,
  Sunlamp: 1,
};

export function CoverageDiagrams({
  language = 'en',
  plan,
  facilitiesInput,
  items,
  displayNames,
  unlockedPlots,
  onChangeUnlockedPlots,
  t,
}: CoverageDiagramsProps) {
  const facilityLabels = MACHINE_PLANNER_TRANSLATIONS[language].facilities as Record<string, string>;
  const getFacilityLabel = (name: string) => facilityLabels[name] ?? name;
  const [selectedPieceIdx, setSelectedPieceIdx] = useState<number | null>(null);

  const envUnits = useMemo(() => {
    const order = ['Warm', 'Scorching', 'Cool', 'Freeze', 'Adequate'];
    const envSteps = plan.coin_items.filter((s) => s.environment && s.status === 'producing');
    const out: Array<{ mode: string; unit: ReturnType<typeof splitByEnvironmentUnit>[number] }> = [];
    for (const mode of order) {
      const rows = envSteps.filter((s) => s.environment === mode);
      if (rows.length === 0) continue;
      const assignments = plan.environment_assignments.filter((a) => a.mode === mode);
      for (const u of splitByEnvironmentUnit(rows, assignments)) {
        out.push({ mode, unit: u });
      }
    }
    return out;
  }, [plan]);

  const homelandCells = useMemo(
    () => getHomelandPlotCells(HOMELAND_PLOTS, HOMELAND_PLOT_SIZE, unlockedPlots),
    [unlockedPlots],
  );

  const homelandLayout = useMemo(() => {
    const ownedFor = (fac: string) =>
      (facilitiesInput[fac] ?? []).reduce((s, tier) => s + (tier.count ?? 0), 0);
    const turnAllocations = allocateTurnFacilities(
      plan.coin_items.map((s) => ({ ...s, status: s.status as any })),
      ownedFor,
      (step) => {
        if (step.status !== 'producing' || !step.item_name) return false;
        if (step.reason.includes('takes turns')) return true;
        const found = items.find((i) => i.name === step.item_name);
        return found ? takesTurns(found) : false;
      },
    );
    return buildHomelandLayout({
      coinItems: plan.coin_items,
      environmentAssignments: plan.environment_assignments,
      facilitiesInput,
      footprints: FACILITY_FOOTPRINTS,
      facilityNames: FACILITIES.map((f) => f.name),
      turnAllocations,
      needsEnvironmentFn: (name) => Boolean(name && items.find((i) => i.name === name)?.environment),
      cells: homelandCells,
    });
  }, [plan, facilitiesInput, items, homelandCells]);

  const bounds = useMemo(() => {
    const allRects = [
      ...homelandCells,
      homelandLayout.storage,
      ...homelandLayout.pieces.flatMap((p) => p.members),
    ];
    if (allRects.length === 0) return { minX: 0, minY: 0, width: 80, height: 60 };
    const minX = Math.min(...allRects.map((r) => r.x)) - 2;
    const minY = Math.min(...allRects.map((r) => r.y)) - 2;
    const maxX = Math.max(...allRects.map((r) => r.x + r.w)) + 2;
    const maxY = Math.max(...allRects.map((r) => r.y + r.h)) + 2;
    return { minX, minY, width: maxX - minX, height: maxY - minY };
  }, [homelandCells, homelandLayout]);

  return (
    <div className="space-y-8">
      {/* Section 1: 2D Environment Coverage Diagrams */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#829477]/20 pb-2">
          <h3 className="font-display-book text-xl font-bold text-[#D9BD83]">
            {t.results.coverageTitle}
          </h3>
          <span className="text-xs text-[#B7B9A7] font-mono tabular-nums">
            {envUnits.length} active unit(s)
          </span>
        </div>

        {envUnits.length === 0 ? (
          <p className="rounded border border-[#829477]/20 bg-[#18221C] px-4 py-3 text-xs text-[#B7B9A7]">
            No environment coverage buildings are required by this production plan.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {envUnits.map(({ mode, unit }, idx) => {
              const bSize = BUILDING_SIZE[unit.building] ?? 1;
              const color = MODE_COLORS[mode] ?? '#D9BD83';
              const minX = Math.min(-4.5, ...unit.layout.map((p) => p.x)) - 1;
              const minY = Math.min(-4.5, ...unit.layout.map((p) => p.y)) - 1;
              const maxX = Math.max(bSize + 4.5, ...unit.layout.map((p) => p.x + p.size)) + 1;
              const maxY = Math.max(bSize + 4.5, ...unit.layout.map((p) => p.y + p.size)) + 1;
              const viewW = maxX - minX;
              const viewH = maxY - minY;

              return (
                <div
                  key={`${mode}-${unit.building}-${idx}`}
                  className="rounded border border-[#829477]/25 bg-[#18221C] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-semibold text-[#F0EBDD]">
                      <span>{unit.building}</span>
                      <span className="mx-1.5 text-[#829477]">·</span>
                      <span style={{ color }}>{mode}</span>
                      {unit.partner && (
                        <>
                          <span className="mx-1.5 text-[#829477]">·</span>
                          <span className="text-[#B7B9A7]">
                            Paired with {unit.partner[0]}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[#B7B9A7]">
                      {unit.layout.length} plots covered
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <svg
                      viewBox={`${minX} ${minY} ${viewW} ${viewH}`}
                      className="h-48 w-full shrink-0 rounded border border-[#829477]/20 bg-[#111914] sm:w-52"
                    >
                      {/* 9x9 coverage aura around building */}
                      <rect
                        x={bSize / 2 - 4.5}
                        y={bSize / 2 - 4.5}
                        width={9}
                        height={9}
                        fill={color}
                        fillOpacity={0.12}
                        stroke={color}
                        strokeOpacity={0.55}
                        strokeDasharray="0.3 0.25"
                        strokeWidth={0.08}
                      />
                      {/* Placed crop plots */}
                      {unit.layout.map((plot, pIdx) => {
                        const fColor = FAC_COLORS[plot.facility] ?? '#8D8F5A';
                        return (
                          <g key={pIdx}>
                            <rect
                              x={plot.x}
                              y={plot.y}
                              width={plot.size}
                              height={plot.size}
                              fill={fColor}
                              fillOpacity={0.8}
                              stroke="#F0EBDD"
                              strokeOpacity={0.55}
                              strokeWidth={0.07}
                            />
                            <text
                              x={plot.x + plot.size / 2}
                              y={plot.y + plot.size / 2 + 0.35}
                              textAnchor="middle"
                              fontSize={Math.min(1.1, plot.size * 0.42)}
                              fill="#F0EBDD"
                              fontWeight="bold"
                            >
                              {plot.facility
                                .split(' ')
                                .map((w) => w[0])
                                .join('')}
                            </text>
                          </g>
                        );
                      })}
                      {/* Environment building */}
                      <rect
                        x={0}
                        y={0}
                        width={bSize}
                        height={bSize}
                        fill={color}
                        stroke="#FFF6E0"
                        strokeWidth={0.1}
                      />
                      {unit.partner && (
                        <rect
                          x={unit.partner[1]}
                          y={unit.partner[2]}
                          width={BUILDING_SIZE[unit.partner[0]] ?? 1}
                          height={BUILDING_SIZE[unit.partner[0]] ?? 1}
                          fill="#94A3B8"
                          stroke="#FFF6E0"
                          strokeWidth={0.1}
                        />
                      )}
                    </svg>

                    <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                      {unit.rows.map((r, rIdx) => (
                        <div
                          key={rIdx}
                          className="flex items-center justify-between gap-2 border-b border-[#829477]/15 pb-1 last:border-b-0"
                        >
                          <div className="min-w-0 truncate text-[#F0EBDD]">
                            <span className="font-semibold">
                              {formatItemDisplayName(r.item_name, displayNames, language)}
                            </span>
                            <span className="ml-1.5 text-[#B7B9A7]">
                              ({getFacilityLabel(r.facility)})
                            </span>
                          </div>
                          <span className="shrink-0 font-mono tabular-nums text-[#D9BD83]">
                            {r.facility_count}x
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Whole Homeland Storage Unit Layout */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#829477]/20 pb-2">
          <div>
            <h3 className="font-display-book text-xl font-bold text-[#D9BD83]">
              {t.results.homelandLayoutTitle}
            </h3>
            <p className="text-xs text-[#B7B9A7]">{t.results.homelandLayoutHint}</p>
          </div>
          <label className="flex flex-wrap items-center gap-2 text-xs text-[#F0EBDD]">
            <span>{t.results.unlockedPlotsLabel}:</span>
            <input
              type="range"
              min={1}
              max={16}
              value={unlockedPlots}
              onChange={(e) => onChangeUnlockedPlots(Number(e.target.value))}
              className="w-24 accent-[#D9BD83]"
            />
            <span className="w-6 text-right font-mono tabular-nums text-[#D9BD83]">
              {unlockedPlots}
            </span>
          </label>
        </div>

        <div className="rounded border border-[#829477]/25 bg-[#18221C] p-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_280px]">
            <svg
              viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
              className="max-h-[460px] w-full rounded border border-[#829477]/20 bg-[#101813]"
            >
              {/* Unlocked homeland plots grid */}
              {homelandCells.map((cell) => (
                <g key={cell.number}>
                  <rect
                    x={cell.x}
                    y={cell.y}
                    width={cell.w}
                    height={cell.h}
                    fill="#19261D"
                    stroke="#829477"
                    strokeOpacity={0.28}
                    strokeWidth={0.18}
                  />
                  <text
                    x={cell.x + 1.1}
                    y={cell.y + 2.2}
                    fontSize={1.8}
                    fill="#829477"
                    fillOpacity={0.45}
                  >
                    {cell.number}
                  </text>
                </g>
              ))}

              {/* Placed facility pieces */}
              {homelandLayout.pieces.map((piece, pIdx) =>
                piece.members.map((m, mIdx) => {
                  const isBuilding = Boolean(m.building);
                  const cat = m.facility ? FACILITY_CATEGORY_BY_NAME.get(m.facility) : undefined;
                  const fill = isBuilding
                    ? MODE_COLORS[m.mode ?? ''] ?? '#9AA0A8'
                    : (m.facility && FAC_COLORS[m.facility]) ??
                      (cat && CAT_COLORS[cat]) ??
                      '#8D8F5A';
                  const isSel = selectedPieceIdx === pIdx;
                  const initials = (m.facility || '?')
                    .split(/[\s-]+/)
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 3)
                    .toUpperCase();
                  return (
                    <g
                      key={`${pIdx}-${mIdx}`}
                      onClick={() => setSelectedPieceIdx(isSel ? null : pIdx)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={m.x}
                        y={m.y}
                        width={m.w}
                        height={m.h}
                        fill={fill}
                        fillOpacity={m.item_name ? 0.85 : 0.38}
                        stroke={isSel ? '#F5CF6B' : '#0B120D'}
                        strokeWidth={isSel ? 0.3 : 0.12}
                      />
                      {Math.min(m.w, m.h) >= 1.5 && (
                        <text
                          x={m.x + m.w / 2}
                          y={m.y + m.h / 2 + 0.45}
                          textAnchor="middle"
                          fontSize={Math.min(1.3, Math.min(m.w, m.h) * 0.42)}
                          fill="#F5EFE2"
                          fontWeight="600"
                        >
                          {initials}
                        </text>
                      )}
                    </g>
                  );
                }),
              )}

              {/* Central Storage Unit */}
              <g>
                <rect
                  x={homelandLayout.storage.x}
                  y={homelandLayout.storage.y}
                  width={homelandLayout.storage.w}
                  height={homelandLayout.storage.h}
                  fill="#D9BD83"
                  stroke="#FFF6E0"
                  strokeWidth={0.22}
                />
                <text
                  x={homelandLayout.storage.x + homelandLayout.storage.w / 2}
                  y={homelandLayout.storage.y + homelandLayout.storage.h / 2 + 0.35}
                  textAnchor="middle"
                  fontSize={0.95}
                  fill="#18221C"
                  fontWeight="bold"
                >
                  SU
                </text>
              </g>
            </svg>

            <div className="space-y-3 text-xs">
              <div className="border-b border-[#829477]/20 pb-2">
                <div className="font-semibold text-[#F0EBDD]">Storage Unit (SU)</div>
                <div className="mt-0.5 font-mono tabular-nums text-[#B7B9A7]">
                  Plots used: {homelandLayout.usedPlots}/{unlockedPlots} · Unplaced:{' '}
                  {homelandLayout.unplaced.length}
                </div>
              </div>

              {selectedPieceIdx != null && homelandLayout.pieces[selectedPieceIdx] ? (
                <div className="space-y-1 rounded border border-[#D9BD83]/35 bg-[#202D24] p-3">
                  <div className="font-semibold text-[#D9BD83]">
                    {homelandLayout.pieces[selectedPieceIdx].label ||
                      (homelandLayout.pieces[selectedPieceIdx].facility
                        ? getFacilityLabel(homelandLayout.pieces[selectedPieceIdx].facility!)
                        : 'Selected Unit')}
                  </div>
                  {homelandLayout.pieces[selectedPieceIdx].members.map((m, idx) => (
                    <div key={idx} className="text-[#F0EBDD]">
                      <span>{m.facility ? getFacilityLabel(m.facility) : m.building}</span>
                      {m.item_name && (
                        <span className="ml-1 text-[#B7B9A7]">
                          → {formatItemDisplayName(m.item_name, displayNames, language)}
                        </span>
                      )}
                      <span className="ml-1 font-mono text-[11px] tabular-nums text-[#829477]">
                        ({m.w}×{m.h})
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[#B7B9A7]">
                  Click any placed tile in the map to inspect its facility and assigned recipe.
                </p>
              )}

              <div className="space-y-1.5 border-t border-[#829477]/20 pt-2">
                <div className="font-semibold text-[#F0EBDD]">Category Legend</div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#B7B9A7]">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#D9BD83]" /> Storage Unit
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#9C6B3B]" /> Farmland
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#4F8A4B]" /> Woodland
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#8A7FC4]" /> Processing
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#5C9BD6]" /> Aniimo Mat.
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 bg-[#D97706]" /> Environment
                  </div>
                </div>
              </div>

              {homelandLayout.unplacedFacilities.length > 0 && (
                <div className="border-t border-[#829477]/20 pt-2 text-[11px] text-[#C58E72]">
                  {t.results.unplacedLabel}:{' '}
                  {homelandLayout.unplacedFacilities.map(getFacilityLabel).join(', ')}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
