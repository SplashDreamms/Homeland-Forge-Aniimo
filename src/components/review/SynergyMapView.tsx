import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Compass,
  Flame,
  Layers,
  Package,
  Snowflake,
  Sprout,
  Sun,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import { EVOLUTION_ITEM_PT_NAMES } from '../../i18n/evolutionTranslations';
import {
  SYNERGY_MAP_TRANSLATIONS,
  formatConflictText,
  formatDutyReason,
  type SynergyMapTranslationBundle,
} from '../../i18n/synergyMapTranslations';
import type { LanguageCode, ObjectiveId } from '../../i18n/translations';
import { adaptCatalogForOptimizer } from '../../optimizer/catalogAdapter';
import {
  clampEvolutionLevels,
  type EvolutionStageResult,
} from '../../optimizer/evolutionPlanner';
import { MAX_HOME_LEVEL } from '../../optimizer/facilityConfig';
import {
  buildMachineStagePlanInput,
  type MachineOverrideMap,
} from '../../optimizer/machinePlanner';
import { MAX_ANIIMO_LEVEL, baseItemName, canonicalBaseItemName } from '../../optimizer/models';
import { EVENT_MIN_HOME_LEVEL } from '../../optimizer/eventCatalog';
import {
  EVENT_PREFS_EVENT,
  FORCED_ITEM_PREFS_EVENT,
  HOME_CRAFT_PREFS_EVENT,
  PURCHASED_RECIPES_EVENT,
  STAR_WISH_STATE_EVENT,
  buildSynergyStageSignature,
  computeCatalogFingerprint,
  getCachedSynergyStagePlan,
  getEventPlotLimits,
  getExcludedSpecialRecipeIds,
  getForcedItemIds,
  getForcedItemIdsSignature,
  getHomeCraftPrefsSignature,
  getPurchasedSignature,
  loadEventPrefs,
  loadForcedItemPrefs,
  loadHomeCraftPrefs,
  loadMachineSettings,
  loadPurchasedRecipes,
  loadStarWishState,
  mergeForcedItemIds,
  setCachedSynergyStagePlan,
  type EventPrefs,
  type ForcedItemPrefs,
  type HomeCraftPrefs,
  type PurchasedRecipesMap,
  type StarWishPlannerState,
} from '../../optimizer/plannerCache';
import { solveHomelandBatch } from '../../optimizer/solverClient';
import { resolveAutoStarWishRequiredItems } from '../../optimizer/starWishPlanner';
import {
  buildFacilityDutyGroups,
  buildInitialSynergyMapState,
  evaluateClusterNodes,
  type MapFacilityNode,
  type SynergyCluster,
  type SynergyMapEvaluation,
  type ThermalEnv,
} from '../../optimizer/synergyMap';
import { MachineIllustrationIcon } from './MachineIcons';
import { FALLBACK_ITEM_ICONS } from './MachinePlannerView';
import { OrnatePageTitleBlock } from './OrnateTitle';
import { PlannerCalculatingOverlay } from './PlannerCalculatingOverlay';

interface SynergyMapViewProps {
  language: LanguageCode;
  objective?: ObjectiveId;
  isDesktop: boolean;
  initialCurrentLevel?: number;
  currentLevel?: number;
  desiredLevel?: number;
  isActive?: boolean;
  recalcNonce?: number;
  onSolvingChange?: (solving: boolean) => void;
}

const ENV_PALETTE: Record<
  ThermalEnv,
  { fill: string; stroke: string; badgeBg: string; badgeText: string; badgeBorder: string }
> = {
  Scorching: {
    fill: '#DC2626',
    stroke: '#FCA5A5',
    badgeBg: 'bg-[#7F1D1D]',
    badgeText: 'text-[#FEE2E2]',
    badgeBorder: 'border-[#F87171]/75',
  },
  Warm: {
    fill: '#D97706',
    stroke: '#FCD34D',
    badgeBg: 'bg-[#78350F]',
    badgeText: 'text-[#FEF3C7]',
    badgeBorder: 'border-[#FBBF24]/75',
  },
  Cool: {
    fill: '#0EA5E9',
    stroke: '#7DD3FC',
    badgeBg: 'bg-[#0C4A6E]',
    badgeText: 'text-[#E0F2FE]',
    badgeBorder: 'border-[#38BDF8]/75',
  },
  Freeze: {
    fill: '#2563EB',
    stroke: '#93C5FD',
    badgeBg: 'bg-[#1E3A8A]',
    badgeText: 'text-[#DBEAFE]',
    badgeBorder: 'border-[#60A5FA]/75',
  },
  Adequate: {
    fill: '#CA8A04',
    stroke: '#FDE047',
    badgeBg: 'bg-[#713F12]',
    badgeText: 'text-[#FEF9C3]',
    badgeBorder: 'border-[#FACC15]/75',
  },
};

const FACILITY_COLOR_VARIANTS: Record<string, Array<{ fill: string; stroke: string }>> = {
  Farmland: [
    { fill: '#8B5426', stroke: '#EDC88E' },
    { fill: '#6C3E18', stroke: '#DFB06E' },
    { fill: '#A46A34', stroke: '#F4D8A6' },
  ],
  Woodland: [
    { fill: '#3B7F2E', stroke: '#A6DF78' },
    { fill: '#2B6E52', stroke: '#8AD9B3' },
    { fill: '#578F2A', stroke: '#C3EA88' },
  ],
  'Tidewhisper Sandcastle': [
    { fill: '#2B729E', stroke: '#92D9F9' },
    { fill: '#22597E', stroke: '#79C4EB' },
  ],
  'Starfall Hammock': [
    { fill: '#57588E', stroke: '#BFC2FA' },
    { fill: '#45467A', stroke: '#A7ABEF' },
  ],
  'Floral Windmill': [
    { fill: '#9A5476', stroke: '#F4B8D4' },
    { fill: '#7E3F5E', stroke: '#E59CBF' },
  ],
};

function blockColorForGroup(
  facility: string,
  variantIndex = 0,
): { fill: string; stroke: string } {
  const variants = FACILITY_COLOR_VARIANTS[facility];
  if (variants && variants.length > 0) {
    return variants[variantIndex % variants.length];
  }
  return { fill: '#5E6846', stroke: '#E4CD98' };
}

function blockColorForNode(node: MapFacilityNode): { fill: string; stroke: string } {
  if (node.kind === 'thermal') {
    const p = node.thermalMode ? ENV_PALETTE[node.thermalMode] : null;
    return p ? { fill: p.fill, stroke: p.stroke } : { fill: '#6B7280', stroke: '#D1D5DB' };
  }
  return blockColorForGroup(node.facility, 0);
}

function formatDurationCompact(seconds: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const rounded = Math.round(seconds);
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rMins = mins % 60;
  return rMins > 0 ? `${hrs}h ${rMins}m` : `${hrs}h`;
}

function resolveProductName(
  itemId: string,
  language: LanguageCode,
  displayNames: Record<string, string>,
  ptCatalogNames: Record<string, string>,
): string {
  const base = baseItemName(itemId);
  if (language === 'pt-BR') {
    if (ptCatalogNames[itemId]) return ptCatalogNames[itemId];
    if (ptCatalogNames[base]) return ptCatalogNames[base];
    if (EVOLUTION_ITEM_PT_NAMES[itemId]) return EVOLUTION_ITEM_PT_NAMES[itemId];
    if (EVOLUTION_ITEM_PT_NAMES[base]) return EVOLUTION_ITEM_PT_NAMES[base];
  }
  if (displayNames[itemId]) return displayNames[itemId];
  if (displayNames[base]) return displayNames[base];
  return base
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function ThermalBadgeIcon({ env, className }: { env: ThermalEnv | null; className?: string }) {
  if (env === 'Scorching' || env === 'Warm') return <Flame className={className} />;
  if (env === 'Cool' || env === 'Freeze') return <Snowflake className={className} />;
  if (env === 'Adequate') return <Sun className={className} />;
  return <Layers className={className} />;
}

function formatTempStepTag(env: ThermalEnv | null): string {
  switch (env) {
    case 'Scorching':
      return '+2';
    case 'Warm':
      return '+1';
    case 'Cool':
      return '-1';
    case 'Freeze':
      return '-2';
    default:
      return '';
  }
}

function EmitterMapSymbol({
  facility,
  cx,
  cy,
  size,
  fill,
  stroke,
}: {
  facility: string;
  cx: number;
  cy: number;
  size: number;
  fill: string;
  stroke: string;
}) {
  const scale = size / 24;
  return (
    <g
      transform={`translate(${cx - size / 2}, ${cy - size / 2}) scale(${scale})`}
      pointerEvents="none"
    >
      {/* Contrast outer square frame + colored square tile */}
      <rect
        x="0.6"
        y="0.6"
        width="22.8"
        height="22.8"
        rx="3.4"
        fill="#0B140C"
        fillOpacity="0.92"
      />
      <rect
        x="1.8"
        y="1.8"
        width="20.4"
        height="20.4"
        rx="2.6"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.6"
      />

      {facility === 'Heat Furnace' ? (
        <>
          <path
            d="M12.3 3.4 C15.2 6.8 18.2 9.5 18.2 13.7 C18.2 17.5 15.5 20.3 12 20.3 C8.5 20.3 5.8 17.5 5.8 13.8 C5.8 10.8 7.5 8.5 9.1 7.1 C9.1 9.1 10.3 10.2 10.7 10.2 C10.4 7.7 11.1 5.1 12.3 3.4 Z"
            fill="#FF9E2C"
            stroke="#3B0B06"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M12.1 9.2 C13.8 11.1 15 12.7 15 14.8 C15 16.9 13.7 18.4 12 18.4 C10.3 18.4 9 16.9 9 14.9 C9 13.2 9.9 11.9 10.8 11.1 C10.8 12.2 11.4 12.8 11.7 12.8 C11.6 11.5 11.8 10.2 12.1 9.2 Z"
            fill="#FFF7C2"
          />
        </>
      ) : facility === 'Cooling Unit' ? (
        <g strokeLinecap="round" strokeLinejoin="round">
          {/* Dark halo for crisp contrast */}
          <g stroke="#062942" strokeWidth="3.2">
            <line x1="12" y1="3.6" x2="12" y2="20.4" />
            <line x1="4.7" y1="7.8" x2="19.3" y2="16.2" />
            <line x1="19.3" y1="7.8" x2="4.7" y2="16.2" />
          </g>
          {/* Main bright crystal axes */}
          <g stroke="#FFFFFF" strokeWidth="1.9">
            <line x1="12" y1="3.6" x2="12" y2="20.4" />
            <line x1="4.7" y1="7.8" x2="19.3" y2="16.2" />
            <line x1="19.3" y1="7.8" x2="4.7" y2="16.2" />
            {/* V-tips */}
            <polyline points="9.6,5.8 12,7.8 14.4,5.8" fill="none" />
            <polyline points="9.6,18.2 12,16.2 14.4,18.2" fill="none" />
            <polyline points="5.4,10.6 7.8,9.6 7.4,7.0" fill="none" />
            <polyline points="16.6,17.0 16.2,14.4 18.6,13.4" fill="none" />
            <polyline points="16.6,7.0 16.2,9.6 18.6,10.6" fill="none" />
            <polyline points="5.4,13.4 7.8,14.4 7.4,17.0" fill="none" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#BAE6FD" stroke="#062942" strokeWidth="1" />
        </g>
      ) : (
        <g strokeLinecap="round">
          <g stroke="#4A2B04" strokeWidth="3.2">
            <line x1="12" y1="3.3" x2="12" y2="5.7" />
            <line x1="12" y1="18.3" x2="12" y2="20.7" />
            <line x1="3.3" y1="12" x2="5.7" y2="12" />
            <line x1="18.3" y1="12" x2="20.7" y2="12" />
            <line x1="5.8" y1="5.8" x2="7.5" y2="7.5" />
            <line x1="16.5" y1="16.5" x2="18.2" y2="18.2" />
            <line x1="18.2" y1="5.8" x2="16.5" y2="7.5" />
            <line x1="7.5" y1="16.5" x2="5.8" y2="18.2" />
          </g>
          <g stroke="#FFF08A" strokeWidth="1.9">
            <line x1="12" y1="3.3" x2="12" y2="5.7" />
            <line x1="12" y1="18.3" x2="12" y2="20.7" />
            <line x1="3.3" y1="12" x2="5.7" y2="12" />
            <line x1="18.3" y1="12" x2="20.7" y2="12" />
            <line x1="5.8" y1="5.8" x2="7.5" y2="7.5" />
            <line x1="16.5" y1="16.5" x2="18.2" y2="18.2" />
            <line x1="18.2" y1="5.8" x2="16.5" y2="7.5" />
            <line x1="7.5" y1="16.5" x2="5.8" y2="18.2" />
          </g>
          <circle cx="12" cy="12" r="4.8" fill="#FFF8CC" stroke="#4A2B04" strokeWidth="1.3" />
          <circle cx="12" cy="12" r="3.4" fill="#FFE047" />
        </g>
      )}
    </g>
  );
}

interface SynergyClusterCardProps {
  cluster: SynergyCluster;
  nodes: MapFacilityNode[];
  selectedNodeId: string | null;
  highlightedNodeIds: Set<string>;
  t: SynergyMapTranslationBundle;
  onSelectNodes: (selectedId: string | null, highlighted: Set<string>) => void;
  getFacilityLabel: (facility: string) => string;
  getProductLabel: (itemId: string) => string;
  getProductImageUrl: (itemId: string) => string | undefined;
  renderProductImage: (itemId: string, productName: string, sizeClass: string) => ReactNode;
}

function SynergyClusterCard({
  cluster,
  nodes,
  selectedNodeId,
  highlightedNodeIds,
  t,
  onSelectNodes,
  getFacilityLabel,
  getProductLabel,
  getProductImageUrl,
  renderProductImage,
}: SynergyClusterCardProps) {
  const clusterEval: SynergyMapEvaluation = useMemo(
    () => evaluateClusterNodes(nodes, 1),
    [nodes],
  );
  const dutyGroups = useMemo(
    () => buildFacilityDutyGroups(nodes, clusterEval),
    [nodes, clusterEval],
  );

  const activeEmitters = useMemo(
    () => nodes.filter((n) => n.kind === 'thermal' && n.thermalMode && n.placed),
    [nodes],
  );

  const selectedNode = useMemo(
    () => (selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [nodes, selectedNodeId],
  );
  const selectedEval = selectedNode
    ? clusterEval.nodeEvalById.get(selectedNode.id) ?? null
    : null;

  // Item-grouped color variants & single unified legend matching grid plots 1:1
  const { itemLegend, groupByNodeId } = useMemo(() => {
    const facCounts = new Map<string, number>();
    const legend: Array<{
      rowKey: string;
      facility: string;
      itemId: string;
      count: number;
      color: string;
      stroke: string;
      nodeIds: string[];
      cycleTimeSeconds: number | null;
      requiredEnv: ThermalEnv | null;
    }> = [];
    const byNode = new Map<string, { color: string; stroke: string }>();

    for (const section of dutyGroups) {
      for (const row of section.rows) {
        if (!row.itemId) continue;
        const variantIdx = facCounts.get(row.facility) ?? 0;
        facCounts.set(row.facility, variantIdx + 1);
        const col = blockColorForGroup(row.facility, variantIdx);
        const info = { color: col.fill, stroke: col.stroke };
        const firstNode = row.nodeIds[0] ? nodes.find((n) => n.id === row.nodeIds[0]) : undefined;
        legend.push({
          rowKey: row.rowKey,
          facility: row.facility,
          itemId: row.itemId,
          count: row.count,
          color: col.fill,
          stroke: col.stroke,
          nodeIds: row.nodeIds,
          cycleTimeSeconds: row.cycleTimeSeconds,
          requiredEnv: firstNode?.requiredEnvironment ?? null,
        });
        for (const nid of row.nodeIds) {
          byNode.set(nid, info);
        }
      }
    }

    return {
      itemLegend: legend,
      groupByNodeId: byNode,
    };
  }, [dutyGroups, nodes]);

  // Square bounding box tightly centered on cluster's thermal auras & machines
  const svgBounds = useMemo(() => {
    const rects = [
      ...nodes.map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h })),
      ...clusterEval.zones.map((z) => z.rect),
    ];
    if (rects.length === 0) {
      return { minX: -9, minY: -9, size: 18 };
    }
    const minX = Math.min(...rects.map((r) => r.x)) - 1.5;
    const minY = Math.min(...rects.map((r) => r.y)) - 1.5;
    const maxX = Math.max(...rects.map((r) => r.x + r.w)) + 1.5;
    const maxY = Math.max(...rects.map((r) => r.y + r.h)) + 1.5;
    const rawW = maxX - minX;
    const rawH = maxY - minY;
    const size = Math.max(16, Math.ceil(Math.max(rawW, rawH)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return {
      minX: cx - size / 2,
      minY: cy - size / 2,
      size,
    };
  }, [nodes, clusterEval.zones]);

  const gridLines = useMemo(() => {
    const startX = Math.floor(svgBounds.minX);
    const endX = Math.ceil(svgBounds.minX + svgBounds.size);
    const startY = Math.floor(svgBounds.minY);
    const endY = Math.ceil(svgBounds.minY + svgBounds.size);
    const xs: number[] = [];
    const ys: number[] = [];
    for (let x = startX; x <= endX; x++) xs.push(x);
    for (let y = startY; y <= endY; y++) ys.push(y);
    return { xs, ys };
  }, [svgBounds]);

  const patternIdOverlap = `hfOverlap_${cluster.id}`;
  const patternIdConflict = `hfConflict_${cluster.id}`;

  return (
    <article className="hf-card-parchment hf-card-interactive overflow-hidden rounded-3xl border-2 text-[#351A09]">
      {/* Cluster Ornate Forest Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#B78234]/75 bg-[#162C19] px-4 py-2.5 text-[#F6E4BE]">
        <div className="flex flex-wrap items-center gap-1.5">
          {activeEmitters.map((em) => {
            const pal = em.thermalMode ? ENV_PALETTE[em.thermalMode] : null;
            const stepTag = formatTempStepTag(em.thermalMode);
            return (
              <motion.button
                key={em.id}
                type="button"
                onClick={() => onSelectNodes(em.id, new Set([em.id]))}
                whileHover={{ y: -1.5, scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 font-serif-book text-[11px] font-bold transition-all ${
                  pal
                    ? `${pal.badgeBg} ${pal.badgeText} ${pal.badgeBorder}`
                    : 'border-[#829477]/50 bg-[#1F3A22] text-[#F4E6C5]'
                } ${selectedNodeId === em.id ? 'ring-2 ring-[#FFE28A]' : ''}`}
              >
                <MachineIllustrationIcon facility={em.facility} className="h-5 w-5 shrink-0" />
                <span>{getFacilityLabel(em.facility)}</span>
                <span className="opacity-70">·</span>
                <span className="uppercase tracking-wider">
                  {em.thermalMode ? t.envNames[em.thermalMode] : ''}
                </span>
                {stepTag && (
                  <span className="rounded-md bg-black/30 px-1.5 font-mono text-[9px] font-black">
                    {stepTag}
                  </span>
                )}
              </motion.button>
            );
          })}

          {clusterEval.overlaps.map((ov) => (
            <span
              key={ov.id}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 font-serif-book text-[11px] font-bold ${
                ov.isOppositeCancellation
                  ? 'border-[#F87171]/80 bg-[#7F1D1D] text-[#FEE2E2]'
                  : 'border-[#FBBF24]/80 bg-[#78350F] text-[#FEF3C7]'
              }`}
            >
              <Layers className="h-3 w-3" />
              <span>{t.map.overlapPill(t.envNames[ov.netMode])}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Single-Column Compact Cluster Body: Static Thermal Map + 1 Legend */}
      <div className="flex flex-col gap-3 p-3.5">
        <div className="hf-frame-forest relative overflow-hidden rounded-2xl border-2 p-2.5">
          <svg
            viewBox={`${svgBounds.minX} ${svgBounds.minY} ${svgBounds.size} ${svgBounds.size}`}
            onClick={() => onSelectNodes(null, new Set())}
            className="aspect-square w-full max-h-[340px] select-none rounded-xl bg-[#0C170E]"
          >
            <defs>
              <pattern
                id={patternIdOverlap}
                width="1"
                height="1"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                  stroke="#FDE68A"
                  strokeWidth="0.16"
                  strokeOpacity="0.55"
                />
              </pattern>
              <pattern
                id={patternIdConflict}
                width="1"
                height="1"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                  stroke="#EF4444"
                  strokeWidth="0.2"
                  strokeOpacity="0.7"
                />
              </pattern>
            </defs>

            {/* Subtle 1x1 Placement Grid */}
            <g pointerEvents="none" opacity={0.18}>
              {gridLines.xs.map((gx) => (
                <line
                  key={`gx-${gx}`}
                  x1={gx}
                  y1={svgBounds.minY}
                  x2={gx}
                  y2={svgBounds.minY + svgBounds.size}
                  stroke="#E9CF94"
                  strokeWidth={gx % 4 === 0 ? 0.08 : 0.035}
                />
              ))}
              {gridLines.ys.map((gy) => (
                <line
                  key={`gy-${gy}`}
                  x1={svgBounds.minX}
                  y1={gy}
                  x2={svgBounds.minX + svgBounds.size}
                  y2={gy}
                  stroke="#E9CF94"
                  strokeWidth={gy % 4 === 0 ? 0.08 : 0.035}
                />
              ))}
            </g>

            {/* Layer 1: 9x9 Thermal Aura Zone Fills (underneath plots) */}
            {clusterEval.zones.map((zone) => {
              const pal = ENV_PALETTE[zone.mode];
              const isHighlighted =
                selectedNodeId === zone.buildingNodeId ||
                (selectedEval?.overlappingThermalIds.includes(zone.buildingNodeId) ?? false);
              return (
                <g key={`zone-${zone.buildingNodeId}`} pointerEvents="none">
                  <rect
                    x={zone.rect.x}
                    y={zone.rect.y}
                    width={zone.rect.w}
                    height={zone.rect.h}
                    rx={0.22}
                    fill={pal.fill}
                    fillOpacity={isHighlighted ? 0.34 : 0.22}
                    className="transition-opacity duration-200"
                  />
                </g>
              );
            })}

            {/* Layer 2: Overlapping Thermal Zone Pattern Fills */}
            {clusterEval.overlaps.map((ov) => (
              <g key={ov.id} pointerEvents="none">
                <rect
                  x={ov.rect.x}
                  y={ov.rect.y}
                  width={ov.rect.w}
                  height={ov.rect.h}
                  fill={
                    ov.isOppositeCancellation
                      ? `url(#${patternIdConflict})`
                      : `url(#${patternIdOverlap})`
                  }
                />
              </g>
            ))}

            {/* Layer 3a: Fixed Influenced Machine Blocks */}
            {nodes
              .filter((n) => n.kind !== 'thermal')
              .map((node) => {
              const ev = clusterEval.nodeEvalById.get(node.id);
              const isSelected = selectedNodeId === node.id;
              const isHighlighted = highlightedNodeIds.has(node.id);
              const hasConflict = Boolean(
                ev &&
                  (ev.placementStatus === 'collision' ||
                    ev.placementStatus === 'wrong_climate' ||
                    ev.placementStatus === 'thermal_canceled' ||
                    ev.placementStatus === 'uncovered'),
              );
              const groupMeta = node.kind === 'facility' ? groupByNodeId.get(node.id) : undefined;
              const colors = groupMeta
                ? { fill: groupMeta.color, stroke: groupMeta.stroke }
                : blockColorForNode(node);
              const minDim = Math.min(node.w, node.h);
              const facDisplay = getFacilityLabel(node.facility);
              const itemDisplay = node.itemId ? getProductLabel(node.itemId) : '';
              const itemImgUrl =
                node.kind === 'facility' && node.itemId
                  ? getProductImageUrl(node.itemId)
                  : undefined;
              const inset = node.kind === 'facility' ? 0.06 : 0;
              const iconSize = Math.min(2.65, minDim * 0.72);
              const centerX = node.x + node.w / 2;
              const centerY = node.y + node.h / 2;

              return (
                <g
                  key={node.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNodes(node.id, new Set([node.id]));
                  }}
                  className="cursor-pointer transition-all duration-150 hover:brightness-115"
                >
                  <title>
                    {`${facDisplay}${node.hasLevels ? ` (${node.machineVersionRoman})` : ''}${
                      itemDisplay ? ` → ${itemDisplay}` : ''
                    }${node.thermalMode ? ` [${t.envNames[node.thermalMode]}]` : ''} — ${
                      ev ? t.details.statuses[ev.placementStatus] : ''
                    }`}
                  </title>

                  {(isSelected || isHighlighted) && (
                    <rect
                      x={node.x - 0.14}
                      y={node.y - 0.14}
                      width={node.w + 0.28}
                      height={node.h + 0.28}
                      rx={0.34}
                      fill="none"
                      stroke="#FFE680"
                      strokeWidth={isSelected ? 0.2 : 0.13}
                    />
                  )}

                  <rect
                    x={node.x + inset}
                    y={node.y + inset}
                    width={Math.max(0.2, node.w - inset * 2)}
                    height={Math.max(0.2, node.h - inset * 2)}
                    rx={0.28}
                    fill={colors.fill}
                    fillOpacity={0.86}
                    stroke={hasConflict ? '#FF5A4F' : colors.stroke}
                    strokeWidth={hasConflict ? 0.18 : 0.08}
                  />

                  {hasConflict && (
                    <rect
                      x={node.x + inset}
                      y={node.y + inset}
                      width={Math.max(0.2, node.w - inset * 2)}
                      height={Math.max(0.2, node.h - inset * 2)}
                      rx={0.28}
                      fill={`url(#${patternIdConflict})`}
                      pointerEvents="none"
                    />
                  )}

                  {itemImgUrl ? (
                    <g pointerEvents="none">
                      <circle
                        cx={centerX}
                        cy={centerY}
                        r={iconSize * 0.52}
                        fill="#121E14"
                        fillOpacity={0.38}
                      />
                      <image
                        href={itemImgUrl}
                        x={centerX - iconSize / 2}
                        y={centerY - iconSize / 2}
                        width={iconSize}
                        height={iconSize}
                        preserveAspectRatio="xMidYMid meet"
                      />
                    </g>
                  ) : (
                    <text
                      x={centerX}
                      y={centerY + Math.max(0.26, minDim * 0.15)}
                      textAnchor="middle"
                      fontSize={Math.max(0.65, Math.min(1.2, minDim * 0.36))}
                      fill="#FFFDF2"
                      stroke="#111C12"
                      strokeWidth={0.11}
                      paintOrder="stroke"
                      fontWeight="900"
                      pointerEvents="none"
                    >
                      {itemDisplay.slice(0, 2).toUpperCase()}
                    </text>
                  )}

                  {hasConflict && (
                    <circle
                      cx={node.x + node.w - 0.22}
                      cy={node.y + 0.22}
                      r={Math.min(0.24, minDim * 0.13)}
                      fill="#EF4444"
                      stroke="#FFF5F5"
                      strokeWidth={0.05}
                      pointerEvents="none"
                    />
                  )}
                </g>
              );
            })}

            {/* Layer 3b: Refined Luminous Dashed Thermal Effect Perimeters (above plots, cleanly visible without heavy black casing) */}
            {clusterEval.zones.map((zone) => {
              const pal = ENV_PALETTE[zone.mode];
              const isHighlighted =
                selectedNodeId === zone.buildingNodeId ||
                (selectedEval?.overlappingThermalIds.includes(zone.buildingNodeId) ?? false);
              return (
                <g key={`zone-outline-${zone.buildingNodeId}`} pointerEvents="none">
                  <rect
                    x={zone.rect.x}
                    y={zone.rect.y}
                    width={zone.rect.w}
                    height={zone.rect.h}
                    rx={0.14}
                    fill="none"
                    stroke={pal.fill}
                    strokeOpacity={isHighlighted ? 0.55 : 0.38}
                    strokeWidth={isHighlighted ? 0.26 : 0.2}
                    strokeDasharray="0.36 0.22"
                  />
                  <rect
                    x={zone.rect.x}
                    y={zone.rect.y}
                    width={zone.rect.w}
                    height={zone.rect.h}
                    rx={0.14}
                    fill="none"
                    stroke={pal.stroke}
                    strokeOpacity={isHighlighted ? 1 : 0.92}
                    strokeWidth={isHighlighted ? 0.16 : 0.12}
                    strokeDasharray="0.36 0.22"
                  />
                </g>
              );
            })}

            {clusterEval.overlaps.map((ov) => {
              const netPal =
                ov.netMode !== 'Canceled' && ov.netMode !== 'Conflict'
                  ? ENV_PALETTE[ov.netMode]
                  : null;
              const strokeCol = ov.isOppositeCancellation
                ? '#F87171'
                : netPal?.stroke ?? '#FBBF24';
              return (
                <g key={`overlap-outline-${ov.id}`} pointerEvents="none">
                  <rect
                    x={ov.rect.x}
                    y={ov.rect.y}
                    width={ov.rect.w}
                    height={ov.rect.h}
                    fill="none"
                    stroke={strokeCol}
                    strokeOpacity={0.85}
                    strokeWidth={0.12}
                    strokeDasharray="0.22 0.16"
                  />
                </g>
              );
            })}

            {/* Layer 3c: Thermal Emitter Square Tiles & Symbols on Top */}
            {nodes
              .filter((n) => n.kind === 'thermal')
              .map((node) => {
                const ev = clusterEval.nodeEvalById.get(node.id);
                const isSelected = selectedNodeId === node.id;
                const isHighlighted = highlightedNodeIds.has(node.id);
                const hasConflict = Boolean(
                  ev &&
                    (ev.placementStatus === 'collision' ||
                      ev.placementStatus === 'wrong_climate' ||
                      ev.placementStatus === 'thermal_canceled' ||
                      ev.placementStatus === 'uncovered'),
                );
                const colors = blockColorForNode(node);
                const minDim = Math.min(node.w, node.h);
                const facDisplay = getFacilityLabel(node.facility);
                const emitterBadgeSize = minDim >= 2 ? 2.15 : 1.75;
                const centerX = node.x + node.w / 2;
                const centerY = node.y + node.h / 2;

                return (
                  <g
                    key={node.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectNodes(node.id, new Set([node.id]));
                    }}
                    className="cursor-pointer transition-all duration-150 hover:brightness-115"
                  >
                    <title>
                      {`${facDisplay}${node.thermalMode ? ` [${t.envNames[node.thermalMode]}]` : ''} — ${
                        ev ? t.details.statuses[ev.placementStatus] : ''
                      }`}
                    </title>

                    {(isSelected || isHighlighted) && (
                      <rect
                        x={node.x - 0.14}
                        y={node.y - 0.14}
                        width={node.w + 0.28}
                        height={node.h + 0.28}
                        rx={0.24}
                        fill="none"
                        stroke="#FFE680"
                        strokeWidth={isSelected ? 0.2 : 0.13}
                      />
                    )}

                    <rect
                      x={node.x}
                      y={node.y}
                      width={Math.max(0.2, node.w)}
                      height={Math.max(0.2, node.h)}
                      rx={0.18}
                      fill={colors.fill}
                      fillOpacity={0.55}
                      stroke={hasConflict ? '#FF5A4F' : colors.stroke}
                      strokeWidth={hasConflict ? 0.18 : 0.11}
                      strokeDasharray="0.22 0.12"
                    />

                    <EmitterMapSymbol
                      facility={node.facility}
                      cx={centerX}
                      cy={centerY}
                      size={emitterBadgeSize}
                      fill={colors.fill}
                      stroke={colors.stroke}
                    />
                  </g>
                );
              })}
          </svg>
        </div>

        {/* Single Cluster Legend (Color + Facility Icon + Facility + Product Icon + Product ×count + Cycle) */}
        {itemLegend.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-2xl border border-[#B78234]/65 bg-[#FAF0D6] px-3 py-2.5 text-[13px]">
            {itemLegend.map((entry) => {
              const isGroupHighlighted = entry.nodeIds.some((id) => highlightedNodeIds.has(id));
              const productLabel = getProductLabel(entry.itemId);
              const envPal = entry.requiredEnv ? ENV_PALETTE[entry.requiredEnv] : null;
              return (
                <motion.button
                  key={entry.rowKey}
                  type="button"
                  onClick={() =>
                    onSelectNodes(entry.nodeIds[0] ?? null, new Set(entry.nodeIds))
                  }
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.14 }}
                  className={`flex min-h-[44px] w-full cursor-pointer flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 rounded-xl px-2.5 py-2 text-left transition-colors sm:min-h-0 sm:flex-nowrap sm:py-1.5 ${
                    isGroupHighlighted ? 'bg-[#FFE7A3] ring-1 ring-[#C9963B]/60' : 'hover:bg-[#F3DFB8]/70'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-4 w-4 shrink-0 rounded-md border"
                      style={{ backgroundColor: entry.color, borderColor: entry.stroke }}
                    />
                    <MachineIllustrationIcon
                      facility={entry.facility}
                      className="h-6 w-6 shrink-0"
                    />
                    <span className="truncate font-serif-book text-[13px] font-bold text-[#351A09]">
                      {getFacilityLabel(entry.facility)}
                    </span>
                    <span className="text-[#7A512B]">:</span>
                    {renderProductImage(entry.itemId, productLabel, 'h-6 w-6')}
                    <span className="truncate font-serif-book text-[13px] font-semibold text-[#2E1405]">
                      {productLabel}
                    </span>
                    <span className="shrink-0 font-mono text-[13px] font-black text-[#6E3409]">
                      ×{entry.count}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pl-6 sm:pl-0">
                    {entry.requiredEnv && envPal && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-serif-book text-[11px] font-bold ${envPal.badgeBg} ${envPal.badgeText} ${envPal.badgeBorder}`}
                      >
                        <ThermalBadgeIcon env={entry.requiredEnv} className="h-3 w-3" />
                        <span>{t.envNames[entry.requiredEnv]}</span>
                      </span>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}

        {/* Read-only compact inspector when clicking a block on the map */}
        <AnimatePresence mode="wait">
          {selectedNode && (
            <motion.div
              key={selectedNode.id}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-2xl border border-[#9E6E2B]/75 bg-[#FFF7E1]/90 px-3 py-2.5 text-[11px] shadow-xs"
            >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MachineIllustrationIcon
                  facility={selectedNode.facility}
                  className="h-6 w-6 shrink-0"
                />
                <span className="font-display-book text-xs font-black text-[#2E1405]">
                  {getFacilityLabel(selectedNode.facility)}
                </span>
                {selectedNode.hasLevels && (
                  <span className="rounded-md border border-[#8E5D2D]/55 bg-[#162C19] px-1.5 font-mono text-[9px] font-bold text-[#F9E6BC]">
                    {selectedNode.machineVersionRoman}
                  </span>
                )}
                {selectedEval && (
                  <span
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                      selectedEval.placementStatus === 'optimal_synergy' ||
                      selectedEval.placementStatus === 'overlap_synergy' ||
                      selectedEval.placementStatus === 'neutral_ok'
                        ? 'border-[#2D6327]/50 bg-[#E0F2D8] text-[#1E4E1B]'
                        : 'border-[#9C261B]/60 bg-[#FADCD8] text-[#8F1E14]'
                    }`}
                  >
                    {t.details.statuses[selectedEval.placementStatus]}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectNodes(null, new Set())}
                className="h-6 cursor-pointer rounded-lg border border-[#9E6E2B]/55 bg-[#FAF0D6] px-2.5 font-serif-book text-[10px] font-bold text-[#5C3313] hover:bg-[#EED5A3]"
              >
                {t.details.closeBtn}
              </button>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-serif-book text-[#351A09]">
              {selectedNode.kind === 'thermal' ? (
                <>
                  <span>
                    <strong className="text-[#5C3313]">{t.details.emittedEnvLabel}:</strong>{' '}
                    {selectedNode.thermalMode
                      ? t.envNames[selectedNode.thermalMode]
                      : t.details.noThermalCoverage}
                  </span>
                  {selectedEval && (
                    <span className="font-mono text-[10px] font-bold text-[#225820]">
                      {t.details.coveredUnitsLabel(selectedEval.coveredSensitiveCount)}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span>
                    <strong className="text-[#5C3313]">{t.details.requiredEnvLabel}:</strong>{' '}
                    {selectedNode.requiredEnvironment
                      ? t.envNames[selectedNode.requiredEnvironment]
                      : t.details.noThermalRequirement}
                  </span>
                  <span>
                    <strong className="text-[#5C3313]">{t.details.receivedEnvLabel}:</strong>{' '}
                    {selectedEval?.isCanceledThermal
                      ? t.envNames.Canceled
                      : selectedEval?.effectiveEnvironment
                        ? t.envNames[selectedEval.effectiveEnvironment]
                        : t.details.noThermalCoverage}
                  </span>
                  {selectedEval && (
                    <span
                      className={`font-mono font-bold ${
                        selectedEval.effectiveSpeedRatio >= 0.99
                          ? 'text-[#225820]'
                          : 'text-[#A02318]'
                      }`}
                    >
                      {Math.round(selectedEval.effectiveSpeedRatio * 100)}%
                    </span>
                  )}
                </>
              )}
            </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Clickable Cluster Conflicts Banner if any conflict exists */}
        {clusterEval.conflicts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#A02318]/50 bg-[#FCE4E1] px-3 py-2 text-[11px] font-semibold text-[#7A1910]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {clusterEval.conflicts.map((conflict) => (
              <button
                key={conflict.id}
                type="button"
                onClick={() => onSelectNodes(conflict.nodeId, new Set([conflict.nodeId]))}
                className="cursor-pointer rounded-xl border border-[#A02318]/35 bg-[#FFF5F5] px-2.5 py-0.5 text-[10px] hover:bg-[#FAD6D3]"
              >
                {formatConflictText(conflict, t, getProductLabel)}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

interface ClimateFreeMapCardProps {
  nodes: MapFacilityNode[];
  selectedNodeId: string | null;
  highlightedNodeIds: Set<string>;
  language: LanguageCode;
  t: SynergyMapTranslationBundle;
  onSelectNodes: (selectedId: string | null, highlighted: Set<string>) => void;
  getFacilityLabel: (facility: string) => string;
  getProductLabel: (itemId: string) => string;
  getProductImageUrl: (itemId: string) => string | undefined;
  renderProductImage: (itemId: string, productName: string, sizeClass: string) => ReactNode;
}

function ClimateFreeMapCard({
  nodes,
  selectedNodeId,
  highlightedNodeIds,
  language,
  t,
  onSelectNodes,
  getFacilityLabel,
  getProductLabel,
  getProductImageUrl,
  renderProductImage,
}: ClimateFreeMapCardProps) {
  const { itemLegend, groupByNodeId } = useMemo(() => {
    const grouped = new Map<
      string,
      {
        rowKey: string;
        facility: string;
        itemId: string;
        count: number;
        nodeIds: string[];
        cycleTimeSeconds: number | null;
      }
    >();

    for (const n of nodes) {
      if (!n.itemId) continue;
      const rowKey = `${n.facility}\0${n.itemId}`;
      const existing = grouped.get(rowKey);
      if (existing) {
        existing.count += 1;
        existing.nodeIds.push(n.id);
      } else {
        grouped.set(rowKey, {
          rowKey,
          facility: n.facility,
          itemId: n.itemId,
          count: 1,
          nodeIds: [n.id],
          cycleTimeSeconds: n.cycleTimeSeconds,
        });
      }
    }

    const facilityOrder = (facility: string): number => {
      if (facility === 'Farmland') return 0;
      if (facility === 'Woodland') return 1;
      return 2;
    };

    const rows = [...grouped.values()].sort(
      (a, b) =>
        facilityOrder(a.facility) - facilityOrder(b.facility) ||
        a.facility.localeCompare(b.facility) ||
        b.count - a.count ||
        a.itemId.localeCompare(b.itemId),
    );

    const facCounts = new Map<string, number>();
    const legend: Array<{
      rowKey: string;
      facility: string;
      itemId: string;
      count: number;
      color: string;
      stroke: string;
      nodeIds: string[];
      cycleTimeSeconds: number | null;
    }> = [];
    const byNode = new Map<string, { color: string; stroke: string }>();

    for (const row of rows) {
      const variantIdx = facCounts.get(row.facility) ?? 0;
      facCounts.set(row.facility, variantIdx + 1);
      const col = blockColorForGroup(row.facility, variantIdx);
      const info = { color: col.fill, stroke: col.stroke };
      legend.push({
        ...row,
        color: col.fill,
        stroke: col.stroke,
      });
      for (const nid of row.nodeIds) {
        byNode.set(nid, info);
      }
    }

    return { itemLegend: legend, groupByNodeId: byNode };
  }, [nodes]);

  const svgBounds = useMemo(() => {
    if (nodes.length === 0) {
      return { minX: -1, minY: -1, size: 12 };
    }
    const minX = Math.min(...nodes.map((r) => r.x)) - 1.5;
    const minY = Math.min(...nodes.map((r) => r.y)) - 1.5;
    const maxX = Math.max(...nodes.map((r) => r.x + r.w)) + 1.5;
    const maxY = Math.max(...nodes.map((r) => r.y + r.h)) + 1.5;
    const rawW = maxX - minX;
    const rawH = maxY - minY;
    const size = Math.max(10, Math.ceil(Math.max(rawW, rawH)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return {
      minX: cx - size / 2,
      minY: cy - size / 2,
      size,
    };
  }, [nodes]);

  const gridLines = useMemo(() => {
    const startX = Math.floor(svgBounds.minX);
    const endX = Math.ceil(svgBounds.minX + svgBounds.size);
    const startY = Math.floor(svgBounds.minY);
    const endY = Math.ceil(svgBounds.minY + svgBounds.size);
    const xs: number[] = [];
    const ys: number[] = [];
    for (let x = startX; x <= endX; x++) xs.push(x);
    for (let y = startY; y <= endY; y++) ys.push(y);
    return { xs, ys };
  }, [svgBounds]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [nodes, selectedNodeId],
  );

  return (
    <article className="hf-card-parchment hf-card-interactive overflow-hidden rounded-3xl border-2 text-[#351A09]">
      {/* Ornate Forest Header Strip matching SynergyClusterCard */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#B78234]/75 bg-[#162C19] px-4 py-2.5 text-[#F6E4BE]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#72A85A]/75 bg-[#1F3E21] px-2.5 py-1 font-serif-book text-[11px] font-bold text-[#E6F7D8]">
            <Sprout className="h-3.5 w-3.5 shrink-0 text-[#9CE67E]" />
            <span>{t.climateFree.sectionTitle}</span>
            <span className="opacity-70">·</span>
            <span className="font-mono text-[10px] font-black text-[#CBEFA8]">
              {t.climateFree.totalBadge(nodes.length)}
            </span>
          </span>
        </div>
      </div>

      {/* Single-Column Compact Body: Grid Map + 1 Legend matching SynergyClusterCard */}
      <div className="flex flex-col gap-3 p-3.5">
        <div className="hf-frame-forest relative overflow-hidden rounded-2xl border-2 p-2.5">
          <svg
            viewBox={`${svgBounds.minX} ${svgBounds.minY} ${svgBounds.size} ${svgBounds.size}`}
            onClick={() => onSelectNodes(null, new Set())}
            className="aspect-square w-full max-h-[340px] select-none rounded-xl bg-[#0C170E]"
          >
            {/* Subtle 1x1 Placement Grid */}
            <g pointerEvents="none" opacity={0.18}>
              {gridLines.xs.map((gx) => (
                <line
                  key={`cf-gx-${gx}`}
                  x1={gx}
                  y1={svgBounds.minY}
                  x2={gx}
                  y2={svgBounds.minY + svgBounds.size}
                  stroke="#E9CF94"
                  strokeWidth={gx % 4 === 0 ? 0.08 : 0.035}
                />
              ))}
              {gridLines.ys.map((gy) => (
                <line
                  key={`cf-gy-${gy}`}
                  x1={svgBounds.minX}
                  y1={gy}
                  x2={svgBounds.minX + svgBounds.size}
                  y2={gy}
                  stroke="#E9CF94"
                  strokeWidth={gy % 4 === 0 ? 0.08 : 0.035}
                />
              ))}
            </g>

            {/* Climate-Free Plot Blocks */}
            {nodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const isHighlighted = highlightedNodeIds.has(node.id);
              const groupMeta = groupByNodeId.get(node.id);
              const colors = groupMeta
                ? { fill: groupMeta.color, stroke: groupMeta.stroke }
                : blockColorForNode(node);
              const minDim = Math.min(node.w, node.h);
              const facDisplay = getFacilityLabel(node.facility);
              const itemDisplay = node.itemId ? getProductLabel(node.itemId) : '';
              const itemImgUrl = node.itemId ? getProductImageUrl(node.itemId) : undefined;
              const inset = 0.06;
              const iconSize = Math.min(2.65, minDim * 0.72);
              const centerX = node.x + node.w / 2;
              const centerY = node.y + node.h / 2;

              return (
                <g
                  key={node.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectNodes(node.id, new Set([node.id]));
                  }}
                  className="cursor-pointer transition-all duration-150 hover:brightness-115"
                >
                  <title>
                    {`${facDisplay}${node.hasLevels ? ` (${node.machineVersionRoman})` : ''}${
                      itemDisplay ? ` → ${itemDisplay}` : ''
                    } — ${t.climateFree.noClimateBadge}`}
                  </title>

                  {(isSelected || isHighlighted) && (
                    <rect
                      x={node.x - 0.14}
                      y={node.y - 0.14}
                      width={node.w + 0.28}
                      height={node.h + 0.28}
                      rx={0.34}
                      fill="none"
                      stroke="#FFE680"
                      strokeWidth={isSelected ? 0.2 : 0.13}
                    />
                  )}

                  <rect
                    x={node.x + inset}
                    y={node.y + inset}
                    width={Math.max(0.2, node.w - inset * 2)}
                    height={Math.max(0.2, node.h - inset * 2)}
                    rx={0.28}
                    fill={colors.fill}
                    fillOpacity={0.86}
                    stroke={colors.stroke}
                    strokeWidth={0.08}
                  />

                  {itemImgUrl ? (
                    <g pointerEvents="none">
                      <circle
                        cx={centerX}
                        cy={centerY}
                        r={iconSize * 0.52}
                        fill="#121E14"
                        fillOpacity={0.38}
                      />
                      <image
                        href={itemImgUrl}
                        x={centerX - iconSize / 2}
                        y={centerY - iconSize / 2}
                        width={iconSize}
                        height={iconSize}
                        preserveAspectRatio="xMidYMid meet"
                      />
                    </g>
                  ) : (
                    <text
                      x={centerX}
                      y={centerY + Math.max(0.26, minDim * 0.15)}
                      textAnchor="middle"
                      fontSize={Math.max(0.65, Math.min(1.2, minDim * 0.36))}
                      fill="#FFFDF2"
                      stroke="#111C12"
                      strokeWidth={0.11}
                      paintOrder="stroke"
                      fontWeight="900"
                      pointerEvents="none"
                    >
                      {itemDisplay.slice(0, 2).toUpperCase()}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Matching Single Color-Coded Legend */}
        {itemLegend.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-2xl border border-[#B78234]/65 bg-[#FAF0D6] px-3 py-2.5 text-[13px]">
            {itemLegend.map((entry) => {
              const isGroupHighlighted = entry.nodeIds.some((id) => highlightedNodeIds.has(id));
              const productLabel = getProductLabel(entry.itemId);
              return (
                <motion.button
                  key={entry.rowKey}
                  type="button"
                  onClick={() =>
                    onSelectNodes(entry.nodeIds[0] ?? null, new Set(entry.nodeIds))
                  }
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.14 }}
                  className={`flex min-h-[44px] w-full cursor-pointer flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 rounded-xl px-2.5 py-2 text-left transition-colors sm:min-h-0 sm:flex-nowrap sm:py-1.5 ${
                    isGroupHighlighted
                      ? 'bg-[#FFE7A3] ring-1 ring-[#C9963B]/60'
                      : 'hover:bg-[#F3DFB8]/70'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="h-4 w-4 shrink-0 rounded-md border"
                      style={{ backgroundColor: entry.color, borderColor: entry.stroke }}
                    />
                    <MachineIllustrationIcon
                      facility={entry.facility}
                      className="h-6 w-6 shrink-0"
                    />
                    <span className="truncate font-serif-book text-[13px] font-bold text-[#351A09]">
                      {getFacilityLabel(entry.facility)}
                    </span>
                    <span className="text-[#7A512B]">:</span>
                    {renderProductImage(entry.itemId, productLabel, 'h-6 w-6')}
                    <span className="truncate font-serif-book text-[13px] font-semibold text-[#2E1405]">
                      {productLabel}
                    </span>
                    <span className="shrink-0 font-mono text-[13px] font-black text-[#6E3409]">
                      ×{entry.count}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pl-6 sm:pl-0">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#5B7D44]/55 bg-[#E4F0D7] px-2 py-0.5 font-serif-book text-[11px] font-bold text-[#254A18]">
                      <Sprout className="h-3 w-3" />
                      <span>{t.climateFree.noClimateBadge}</span>
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}

        {/* Read-only compact inspector when clicking a block on the map */}
        <AnimatePresence mode="wait">
          {selectedNode && (
            <motion.div
              key={selectedNode.id}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-2xl border border-[#9E6E2B]/75 bg-[#FFF7E1]/90 px-3 py-2.5 text-[11px] shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MachineIllustrationIcon
                    facility={selectedNode.facility}
                    className="h-6 w-6 shrink-0"
                  />
                  <span className="font-display-book text-xs font-black text-[#2E1405]">
                    {getFacilityLabel(selectedNode.facility)}
                  </span>
                  {selectedNode.hasLevels && (
                    <span className="rounded-md border border-[#8E5D2D]/55 bg-[#162C19] px-1.5 font-mono text-[9px] font-bold text-[#F9E6BC]">
                      {selectedNode.machineVersionRoman}
                    </span>
                  )}
                  <span className="rounded-lg border border-[#2D6327]/50 bg-[#E0F2D8] px-2 py-0.5 text-[10px] font-bold text-[#1E4E1B]">
                    {t.climateFree.noClimateBadge}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectNodes(null, new Set())}
                  className="h-6 cursor-pointer rounded-lg border border-[#9E6E2B]/55 bg-[#FAF0D6] px-2.5 font-serif-book text-[10px] font-bold text-[#5C3313] hover:bg-[#EED5A3]"
                >
                  {t.details.closeBtn}
                </button>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-serif-book text-[#351A09]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {selectedNode.itemId && (
                    <span className="inline-flex items-center gap-1.5">
                      <strong className="text-[#5C3313]">{t.details.producingLabel}:</strong>
                      {renderProductImage(
                        selectedNode.itemId,
                        getProductLabel(selectedNode.itemId),
                        'h-4 w-4',
                      )}
                      <span className="font-semibold">
                        {getProductLabel(selectedNode.itemId)}
                      </span>
                    </span>
                  )}
                  <span>
                    <strong className="text-[#5C3313]">{t.details.cycleTimeLabel}:</strong>{' '}
                    <span className="font-mono font-bold">
                      {formatDurationCompact(selectedNode.cycleTimeSeconds)}
                    </span>
                  </span>
                </div>
                <span className="font-semibold text-[#254A18]">
                  {t.climateFree.placementTip}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-serif-book text-[#351A09]">
                <span>
                  <strong className="text-[#5C3313]">{t.details.recommendedAniimoLabel}:</strong>{' '}
                  {selectedNode.operatorTasks.length > 0
                    ? selectedNode.operatorTasks
                        .map((op) => {
                          const abilityLabel = t.abilities[op.ability] ?? op.ability;
                          const jobLabel =
                            op.jobs.length > 0
                              ? `${op.jobs.map((j) => t.jobNames[j] ?? j).join('/')}: `
                              : '';
                          const pers =
                            op.personalityApplied && op.personalityName
                              ? ` (${t.personalities[op.personalityName] ?? op.personalityName} +20%)`
                              : '';
                          return `${jobLabel}${abilityLabel} ${t.duties.levelBadge(op.recommendedLevel)}${pers}`;
                        })
                        .join(' · ')
                    : t.details.noAniimoRequired}
                </span>
              </div>

              <div className="mt-1 font-serif-book text-[#4C2A10]">
                <strong className="text-[#5C3313]">{t.details.reasonLabel}:</strong>{' '}
                {formatDutyReason({
                  rawReason: selectedNode.reason,
                  profitKind: selectedNode.profitKind,
                  language,
                  t,
                  resolveProductNameFn: getProductLabel,
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </article>
  );
}

export function SynergyMapView({
  language,
  objective = 'upgrade_motorhome',
  isDesktop,
  initialCurrentLevel,
  currentLevel: currentLevelProp,
  desiredLevel: desiredLevelProp,
  isActive = true,
  recalcNonce = 0,
  onSolvingChange,
}: SynergyMapViewProps) {
  const db = useDatabase();
  const t = SYNERGY_MAP_TRANSLATIONS[language];
  const isProfitMode = objective === 'accumulate_money';
  const savedMach = useMemo(() => loadMachineSettings(), []);

  const initialLevels = useMemo(() => {
    const startFrom =
      typeof currentLevelProp === 'number'
        ? currentLevelProp
        : typeof initialCurrentLevel === 'number'
          ? initialCurrentLevel
          : savedMach?.currentLevel ?? 10;
    const startTo =
      typeof desiredLevelProp === 'number'
        ? desiredLevelProp
        : savedMach?.desiredLevel ?? Math.min(MAX_HOME_LEVEL, startFrom + 1);
    return clampEvolutionLevels(startFrom, startTo, objective);
  }, [currentLevelProp, desiredLevelProp, initialCurrentLevel, savedMach, objective]);

  const [fromLevel, setFromLevel] = useState<number>(initialLevels.fromLevel);
  const [toLevel, setToLevel] = useState<number>(initialLevels.toLevel);
  const [activeStageFrom, setActiveStageFrom] = useState<number>(initialLevels.fromLevel);
  const [maxAniimoLevel, setMaxAniimoLevel] = useState<number>(
    () => savedMach?.maxAniimoLevel ?? MAX_ANIIMO_LEVEL,
  );
  const [includePersonalityBonus, setIncludePersonalityBonus] = useState<boolean>(
    () => savedMach?.includePersonalityBonus ?? true,
  );
  const [viewEventPrefs, setViewEventPrefs] = useState<EventPrefs>(() => loadEventPrefs());
  const seasonEnabled =
    viewEventPrefs.enabled && activeStageFrom >= EVENT_MIN_HOME_LEVEL;
  const seasonCurrencyPerDay = viewEventPrefs.dailyBudget;
  const seasonPlotLimits = useMemo(() => getEventPlotLimits(viewEventPrefs), [viewEventPrefs]);
  const [machineOverrides, setMachineOverrides] = useState<MachineOverrideMap>(
    () => savedMach?.machineOverrides ?? {},
  );
  const [purchasedRecipes, setPurchasedRecipes] = useState<PurchasedRecipesMap>(() =>
    loadPurchasedRecipes(),
  );
  const [homeCraftPrefs, setHomeCraftPrefs] = useState<HomeCraftPrefs>(() =>
    loadHomeCraftPrefs(),
  );
  const [forcedItemPrefs, setForcedItemPrefs] = useState<ForcedItemPrefs>(() =>
    loadForcedItemPrefs(),
  );
  const [starWishState, setStarWishState] = useState<StarWishPlannerState>(() =>
    loadStarWishState(),
  );

  useEffect(() => {
    if (typeof currentLevelProp === 'number') {
      const targetDesired =
        typeof desiredLevelProp === 'number' ? desiredLevelProp : currentLevelProp + 1;
      const clamped = clampEvolutionLevels(currentLevelProp, targetDesired, objective);
      setFromLevel(clamped.fromLevel);
      setToLevel(clamped.toLevel);
      setActiveStageFrom((prev) =>
        prev >= clamped.fromLevel && prev < clamped.toLevel ? prev : clamped.fromLevel,
      );
    }
  }, [currentLevelProp, desiredLevelProp, objective]);

  useEffect(() => {
    if (!isActive) return;
    const latest = loadMachineSettings();
    setViewEventPrefs(loadEventPrefs());
    setStarWishState(loadStarWishState());
    if (!latest) return;
    setMaxAniimoLevel(latest.maxAniimoLevel);
    setIncludePersonalityBonus(latest.includePersonalityBonus);
    setMachineOverrides(latest.machineOverrides ?? {});
  }, [isActive]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const ce = ev as CustomEvent<PurchasedRecipesMap>;
      if (ce.detail) setPurchasedRecipes({ ...ce.detail });
    };
    const onCraft = (ev: Event) => {
      const ce = ev as CustomEvent<HomeCraftPrefs>;
      setHomeCraftPrefs(ce.detail ?? loadHomeCraftPrefs());
    };
    const onForced = (ev: Event) => {
      const ce = ev as CustomEvent<ForcedItemPrefs>;
      setForcedItemPrefs(ce.detail ?? loadForcedItemPrefs());
    };
    const onEvent = (ev: Event) => {
      const ce = ev as CustomEvent<EventPrefs>;
      setViewEventPrefs(ce.detail ?? loadEventPrefs());
    };
    const onStarWish = (ev: Event) => {
      const ce = ev as CustomEvent<StarWishPlannerState>;
      setStarWishState(ce.detail ?? loadStarWishState());
    };
    window.addEventListener(PURCHASED_RECIPES_EVENT, handler);
    window.addEventListener(HOME_CRAFT_PREFS_EVENT, onCraft);
    window.addEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
    window.addEventListener(EVENT_PREFS_EVENT, onEvent);
    window.addEventListener(STAR_WISH_STATE_EVENT, onStarWish);
    return () => {
      window.removeEventListener(PURCHASED_RECIPES_EVENT, handler);
      window.removeEventListener(HOME_CRAFT_PREFS_EVENT, onCraft);
      window.removeEventListener(FORCED_ITEM_PREFS_EVENT, onForced);
      window.removeEventListener(EVENT_PREFS_EVENT, onEvent);
      window.removeEventListener(STAR_WISH_STATE_EVENT, onStarWish);
    };
  }, []);

  const catalog = useMemo(
    () =>
      adaptCatalogForOptimizer({
        mode: 'integrated',
        verifiedOnly: false,
        items: db.items,
        recipes: db.recipes,
        facilities: db.facilities,
        events: db.events,
        itemMeta: db.itemMeta,
        recipeMeta: db.recipeMeta,
      }),
    [db.items, db.recipes, db.facilities, db.events, db.itemMeta, db.recipeMeta],
  );

  const ptCatalogNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of db.items) {
      const rawPt = item.name?.['pt-BR']?.trim();
      if (rawPt) {
        const pt =
          item.id === 'flower_bread' && rawPt === 'Pão Floral'
            ? 'Pão de Flor'
            : rawPt;
        map[item.id] = pt;
        map[baseItemName(item.id)] = pt;
      }
    }
    return map;
  }, [db.items]);

  const catalogFingerprint = useMemo(() => computeCatalogFingerprint(catalog), [catalog]);
  const purchasedSignature = useMemo(
    () => getPurchasedSignature(purchasedRecipes),
    [purchasedRecipes],
  );
  const homeCraftSignature = useMemo(
    () => getHomeCraftPrefsSignature(homeCraftPrefs),
    [homeCraftPrefs],
  );
  const clampedStageFrom = Math.max(fromLevel, Math.min(toLevel - 1, activeStageFrom));
  const clampedStageTo = clampedStageFrom + 1;

  const autoStarWishIds = useMemo(() => {
    if (db.loading) return [];
    return resolveAutoStarWishRequiredItems({
      homeLevel: clampedStageFrom,
      desiredHomeLevel: isProfitMode ? clampedStageFrom : Math.max(clampedStageTo, toLevel),
      catalog,
      dbItems: db.items,
      dbRecipes: db.recipes,
      dbFacilities: db.facilities,
      eventPrefs: viewEventPrefs,
      starWishState,
      machineOverrides,
    });
  }, [
    db.loading,
    clampedStageFrom,
    isProfitMode,
    clampedStageTo,
    toLevel,
    catalog,
    db.items,
    db.recipes,
    db.facilities,
    viewEventPrefs,
    starWishState,
    machineOverrides,
  ]);
  const forcedItemIds = useMemo(
    () => mergeForcedItemIds(getForcedItemIds(forcedItemPrefs), autoStarWishIds),
    [forcedItemPrefs, autoStarWishIds],
  );
  const forcedItemSignature = useMemo(
    () => getForcedItemIdsSignature(forcedItemIds),
    [forcedItemIds],
  );
  const excludedRecipes = useMemo(
    () => getExcludedSpecialRecipeIds(purchasedRecipes),
    [purchasedRecipes],
  );

  const stageSignature = useMemo(
    () =>
      buildSynergyStageSignature({
        objective,
        atLevel: clampedStageFrom,
        targetNextLevel: clampedStageTo,
        maxAniimoLevel,
        includePersonalityBonus,
        seasonEnabled,
        seasonCurrencyPerDay,
        seasonPlotLimits,
        purchasedSignature,
        homeCraftSignature,
        forcedItemSignature,
        machineOverrides,
        catalogFingerprint,
      }),
    [
      objective,
      clampedStageFrom,
      clampedStageTo,
      maxAniimoLevel,
      includePersonalityBonus,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      purchasedSignature,
      homeCraftSignature,
      forcedItemSignature,
      machineOverrides,
      catalogFingerprint,
    ],
  );

  const [stageResult, setStageResult] = useState<EvolutionStageResult | null>(() =>
    getCachedSynergyStagePlan(stageSignature),
  );
  const [isSolving, setIsSolving] = useState<boolean>(false);
  const [solveError, setSolveError] = useState<string | null>(null);
  const solveGenRef = useRef<number>(0);
  const solvedSigRef = useRef<string>(stageResult ? stageSignature : '');

  const runStageSolve = useCallback(
    async (force = false) => {
      if (db.loading) return;
      if (!force) {
        const hit = getCachedSynergyStagePlan(stageSignature);
        if (hit) {
          solvedSigRef.current = stageSignature;
          setSolveError(null);
          setStageResult(hit);
          return;
        }
      }

      const planInput = buildMachineStagePlanInput({
        objective,
        atLevel: clampedStageFrom,
        targetNextLevel: clampedStageTo,
        stock: [],
        maxAniimoLevel,
        includePersonalityBonus,
        overrides: machineOverrides,
        seasonEnabled,
        seasonCurrencyPerDay,
        seasonPlotLimits,
        exclude: excludedRecipes,
        skipLayouts: false,
        homeCraftPrefs,
        forcedItemIds,
      });

      if (!planInput) return;

      const gen = ++solveGenRef.current;
      setIsSolving(true);
      setSolveError(null);

      try {
        const resMap = await solveHomelandBatch(
          [{ key: stageSignature, input: planInput }],
          {
            baseItems: catalog.baseItems,
            seasonItems: catalog.seasonItems,
            unverifiedList: catalog.unverifiedList,
          },
          {
            isCancelled: () => solveGenRef.current !== gen,
            concurrency: 1,
          },
        );
        if (solveGenRef.current !== gen) return;
        const solved = resMap.get(stageSignature);
        if (solved) {
          const result: EvolutionStageResult = {
            fromLevel: clampedStageFrom,
            toLevel: clampedStageTo,
            plan: solved.plan,
          };
          solvedSigRef.current = stageSignature;
          setCachedSynergyStagePlan(stageSignature, result);
          setStageResult(result);
        }
      } catch (err) {
        if (solveGenRef.current !== gen) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('cancelled') && !msg.toLowerCase().includes('superseded')) {
          setSolveError(msg);
        }
      } finally {
        if (solveGenRef.current === gen) {
          setIsSolving(false);
        }
      }
    },
    [
      db.loading,
      stageSignature,
      objective,
      clampedStageFrom,
      clampedStageTo,
      maxAniimoLevel,
      includePersonalityBonus,
      machineOverrides,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      excludedRecipes,
      homeCraftPrefs,
      forcedItemIds,
      catalog,
    ],
  );

  useEffect(() => {
    if (!isActive || db.loading) return;
    if (solvedSigRef.current === stageSignature && stageResult) return;

    const cached = getCachedSynergyStagePlan(stageSignature);
    if (cached) {
      solvedSigRef.current = stageSignature;
      setSolveError(null);
      setStageResult(cached);
      return;
    }

    const timer = window.setTimeout(() => {
      void runStageSolve(false);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isActive, db.loading, stageSignature, stageResult, runStageSolve]);

  useEffect(() => {
    onSolvingChange?.(isSolving);
  }, [isSolving, onSolvingChange]);

  const lastRecalcNonceRef = useRef<number>(recalcNonce);
  useEffect(() => {
    if (recalcNonce > 0 && recalcNonce !== lastRecalcNonceRef.current) {
      lastRecalcNonceRef.current = recalcNonce;
      void runStageSolve(true);
    }
  }, [recalcNonce, runStageSolve]);

  const initialClusterBundle = useMemo(() => {
    if (!stageResult) return null;
    const planInput = buildMachineStagePlanInput({
      objective,
      atLevel: clampedStageFrom,
      targetNextLevel: clampedStageTo,
      stock: [],
      maxAniimoLevel,
      includePersonalityBonus,
      overrides: machineOverrides,
      seasonEnabled,
      seasonCurrencyPerDay,
      seasonPlotLimits,
      exclude: excludedRecipes,
      skipLayouts: false,
      homeCraftPrefs,
      forcedItemIds,
    });
    if (!planInput) return null;
    return buildInitialSynergyMapState({
      plan: stageResult.plan,
      catalog,
      facilitiesInput: planInput.facilities,
      seasonEnabled,
      atLevel: clampedStageFrom,
      maxAniimoLevel,
      includePersonalityBonus,
    });
  }, [
    stageResult,
    objective,
    clampedStageFrom,
    clampedStageTo,
    maxAniimoLevel,
    includePersonalityBonus,
    machineOverrides,
    seasonEnabled,
    seasonCurrencyPerDay,
    seasonPlotLimits,
    excludedRecipes,
    homeCraftPrefs,
    forcedItemIds,
    catalog,
  ]);

  const [nodes, setNodes] = useState<MapFacilityNode[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightedNodeIds, setHighlightedNodeIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!initialClusterBundle) {
      setNodes([]);
      return;
    }
    const allNodes = [
      ...initialClusterBundle.clusters.flatMap((c) => c.nodes),
      ...initialClusterBundle.uncoveredNodes,
      ...initialClusterBundle.climateFreeNodes,
    ];
    setNodes(allNodes);
    setSelectedNodeId((prev) => (prev && allNodes.some((n) => n.id === prev) ? prev : null));
    setHighlightedNodeIds(new Set());
  }, [initialClusterBundle]);

  const clusters = initialClusterBundle?.clusters ?? [];
  const climateFreeNodes = initialClusterBundle?.climateFreeNodes ?? [];

  const getProductLabel = useCallback(
    (itemId: string) =>
      resolveProductName(itemId, language, catalog.displayNames, ptCatalogNames),
    [language, catalog.displayNames, ptCatalogNames],
  );

  const getFacilityLabel = useCallback(
    (facility: string) => t.facilities[facility] || facility,
    [t.facilities],
  );

  const getProductImageUrl = useCallback(
    (itemId: string): string | undefined => {
      const base = baseItemName(itemId);
      const canon = canonicalBaseItemName(itemId);
      return (
        FALLBACK_ITEM_ICONS[itemId] ??
        catalog.itemImageUrls[itemId] ??
        FALLBACK_ITEM_ICONS[base] ??
        catalog.itemImageUrls[base] ??
        FALLBACK_ITEM_ICONS[canon] ??
        catalog.itemImageUrls[canon]
      );
    },
    [catalog.itemImageUrls],
  );

  const renderProductImage = useCallback(
    (itemId: string, productName: string, sizeClass: string) => {
      const imgUrl = getProductImageUrl(itemId);
      if (imgUrl) {
        return (
          <img
            src={imgUrl}
            alt={productName}
            referrerPolicy="no-referrer"
            className={`${sizeClass} shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(45,22,6,0.28)]`}
          />
        );
      }
      return <Package className={`${sizeClass} shrink-0 text-[#7B4B1E]`} />;
    },
    [getProductImageUrl],
  );

  return (
    <div
      className={
        isDesktop
          ? 'relative flex h-full w-full flex-col overflow-hidden text-[#351A09]'
          : 'relative flex flex-col overflow-hidden text-[#351A09]'
      }
    >
      {/* 1. Ornate Book Header */}
      <header
        className={
          isDesktop
            ? 'relative shrink-0 px-[1.2cqw] pb-[0.55cqw] pt-[0.6cqw]'
            : 'relative px-3 pb-3 pt-2.5'
        }
      >
        <OrnatePageTitleBlock
          isDesktop={isDesktop}
          sizeVariant="medium"
          maxWidthDesktop="max-w-[78%]"
          title={t.headerTitle}
          subtitle={t.headerSubtitle}
          icon={
            <Compass
              className={
                isDesktop
                  ? 'relative h-[1.42cqw] w-[1.42cqw] text-[#4B2509]'
                  : 'relative h-5 w-5 text-[#4B2509]'
              }
            />
          }
        />
      </header>

      {/* Scrollable Main Content inside Open Book Page */}
      <div
        className={
          isDesktop
            ? 'parchment-scroll relative flex-1 space-y-[0.72cqw] overflow-y-auto px-[0.95cqw] pb-[1.1cqw]'
            : 'space-y-3 px-3 pb-6'
        }
      >
        {solveError && (
          <div className="hf-alert-parchment flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold text-[#8A1F14]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{solveError}</span>
          </div>
        )}

        {/* 4. Thermal Cluster Maps + Climate-Free Map — 2 Maps per Row Grid */}
        {clusters.length === 0 && climateFreeNodes.length === 0 && !isSolving ? (
          <section className="hf-card-parchment rounded-3xl border-2 p-6 text-center">
            <Sun className="mx-auto h-9 w-9 text-[#9E6E2B]" />
            <h2 className="hf-title-ornate mt-2 text-base font-black sm:text-lg">
              {t.map.noThermalNeededTitle}
            </h2>
            <p className="mx-auto mt-1 max-w-xl font-serif-book text-xs leading-relaxed text-[#5C3313]">
              {t.map.noThermalNeededNote}
            </p>
          </section>
        ) : (
          <div className="space-y-3.5">
            {clusters.length === 0 && !isSolving && (
              <section className="hf-card-parchment rounded-3xl border-2 p-5 text-center">
                <Sun className="mx-auto h-8 w-8 text-[#9E6E2B]" />
                <h2 className="hf-title-ornate mt-2 text-base font-black sm:text-lg">
                  {t.map.noThermalNeededTitle}
                </h2>
                <p className="mx-auto mt-1 max-w-xl font-serif-book text-xs leading-relaxed text-[#5C3313]">
                  {t.map.noThermalNeededNote}
                </p>
              </section>
            )}
            <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-2">
              {clusters.map((cluster) => {
                const clusterNodes = nodes.filter((n) => n.clusterId === cluster.id);
                return (
                  <SynergyClusterCard
                    key={cluster.id}
                    cluster={cluster}
                    nodes={clusterNodes}
                    selectedNodeId={selectedNodeId}
                    highlightedNodeIds={highlightedNodeIds}
                    t={t}
                    onSelectNodes={(selId, hl) => {
                      setSelectedNodeId(selId);
                      setHighlightedNodeIds(hl);
                    }}
                    getFacilityLabel={getFacilityLabel}
                    getProductLabel={getProductLabel}
                    getProductImageUrl={getProductImageUrl}
                    renderProductImage={renderProductImage}
                  />
                );
              })}

              {climateFreeNodes.length > 0 && !isSolving && (
                <ClimateFreeMapCard
                  nodes={climateFreeNodes}
                  selectedNodeId={selectedNodeId}
                  highlightedNodeIds={highlightedNodeIds}
                  language={language}
                  t={t}
                  onSelectNodes={(selId, hl) => {
                    setSelectedNodeId(selId);
                    setHighlightedNodeIds(hl);
                  }}
                  getFacilityLabel={getFacilityLabel}
                  getProductLabel={getProductLabel}
                  getProductImageUrl={getProductImageUrl}
                  renderProductImage={renderProductImage}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Calculating Overlay */}
      <AnimatePresence>
        {isSolving && (
          <PlannerCalculatingOverlay
            key="synergy-calc-overlay"
            variant="parchment-overlay"
            language={language}
            contextChips={
              isProfitMode
                ? [language === 'pt-BR' ? `Motorhome Nv. ${clampedStageFrom}` : `Motorhome Lv. ${clampedStageFrom}`]
                : [t.controls.stageOption(clampedStageFrom, clampedStageTo)]
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}
