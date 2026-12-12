import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  FACILITIES,
  FACILITY_CATEGORIES,
  LEVEL_UP_COSTS,
  MAX_HOME_LEVEL,
  PERSONALITY_PAIRS,
} from '../../optimizer/facilityConfig';
import {
  QUICK_PREFIX,
  canonicalBaseItemName,
  defaultLevelFor,
  MAX_ANIIMO_LEVEL,
} from '../../optimizer/models';
import { DAILY_EVENT_CURRENCY_MAX, EVENT_MIN_HOME_LEVEL } from '../../optimizer/eventCatalog';
import type { RecipeInfo } from '../../optimizer/preparedInput';
import { MACHINE_PLANNER_TRANSLATIONS } from '../../i18n/machinePlannerTranslations';
import type { PlannerTranslationBundle } from '../../i18n/plannerTranslations';
import type { LanguageCode } from '../../i18n/translations';
import {
  formatItemDisplayName,
  type PlannerConfigState,
} from './plannerTypes';
import { AbilityElementIcon } from '../review/MachineIcons';

interface PlannerConfigPanelProps {
  language: LanguageCode;
  config: PlannerConfigState;
  onChange: (updater: (prev: PlannerConfigState) => PlannerConfigState) => void;
  onApplyRvPreset: (homeLevel: number) => void;
  onResetDefaults: () => void;
  onClose?: () => void;
  recipes: RecipeInfo[];
  displayNames: Record<string, string>;
  t: PlannerTranslationBundle;
}

const ALL_ABILITIES = [
  'Earth',
  'Water',
  'Fire',
  'Grass',
  'Wind',
  'Dark',
  'Ice',
  'Light',
  'Lightning',
  'Artisanship',
  'Perfumery',
  'Leisure',
] as const;

const RESIDENT_FACILITIES = [
  'Tidewhisper Sandcastle',
  'Dewy House',
  'Nimbus Bed',
  'Starfall Hammock',
  'Floral Windmill',
] as const;

const ENV_BUILDING_DEFAULTS: Array<[string, string]> = [
  ['Heat Furnace', 'Fire'],
  ['Cooling Unit', 'Ice'],
  ['Sunlamp', 'Light'],
];

export function PlannerConfigPanel({
  language,
  config,
  onChange,
  onApplyRvPreset,
  onResetDefaults,
  onClose,
  recipes,
  displayNames,
  t,
}: PlannerConfigPanelProps) {
  const [openSection, setOpenSection] = useState<string>('facilities');
  const [excludeQuery, setExcludeQuery] = useState('');
  const facilityNames = MACHINE_PLANNER_TRANSLATIONS[language].facilities;
  const getFacilityLabel = (fac: string) => facilityNames[fac] ?? fac;

  const toggleSection = (key: string) => {
    setOpenSection((prev) => (prev === key ? '' : key));
  };

  const uniqueRecipeNames = useMemo(() => {
    const groups = new Map<string, { primary: RecipeInfo; variants: RecipeInfo[] }>();
    for (const r of recipes) {
      const canon = canonicalBaseItemName(r.name);
      const existing = groups.get(canon);
      if (!existing) {
        groups.set(canon, { primary: r, variants: [r] });
      } else {
        existing.variants.push(r);
        if (existing.primary.name.startsWith(QUICK_PREFIX) && !r.name.startsWith(QUICK_PREFIX)) {
          existing.primary = r;
        }
      }
    }
    const q = excludeQuery.trim().toLowerCase();
    return [...groups.values()]
      .filter(({ primary, variants }) => {
        if (!q) return true;
        return variants.some((v) => {
          const disp = formatItemDisplayName(v.name, displayNames, language).toLowerCase();
          const fac = getFacilityLabel(v.facility).toLowerCase();
          return (
            disp.includes(q) ||
            v.name.toLowerCase().includes(q) ||
            primary.name.toLowerCase().includes(q) ||
            fac.includes(q)
          );
        });
      })
      .map(({ primary }) => primary)
      .sort((a, b) =>
        formatItemDisplayName(a.name, displayNames, language).localeCompare(
          formatItemDisplayName(b.name, displayNames, language),
        ),
      );
  }, [recipes, excludeQuery, displayNames, language]);

  const excludedCount = useMemo(
    () => new Set(config.exclude.map(canonicalBaseItemName)).size,
    [config.exclude],
  );

  const levelUpCost =
    config.levelUpTarget != null ? LEVEL_UP_COSTS[config.levelUpTarget] ?? null : null;

  const SectionHeader = ({
    id,
    title,
    summary,
  }: {
    id: string;
    title: string;
    summary?: string;
  }) => {
    const isOpen = openSection === id;
    return (
      <button
        type="button"
        onClick={() => toggleSection(id)}
        className="hf-tactile flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 border-b border-[#829477]/20 px-3 py-2.5 text-left hover:bg-[#243329] md:min-h-0"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#F0EBDD]">{title}</div>
          {summary && <div className="truncate text-[11px] text-[#B7B9A7]">{summary}</div>}
        </div>
        <ChevronRight
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ease-out ${
            isOpen ? 'rotate-90 text-[#D9BD83]' : 'rotate-0 text-[#829477]'
          }`}
        />
      </button>
    );
  };

  return (
    <aside className="flex w-full flex-col border-b border-[#829477]/25 bg-[#18221C] lg:w-[350px] lg:shrink-0 lg:border-r lg:border-b-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#829477]/25 px-4 py-3">
        <h2 className="font-display-book text-lg font-bold text-[#D9BD83]">
          {t.config.sectionTitle}
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onResetDefaults}
            className="hf-tactile inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded border border-[#829477]/30 px-2.5 py-1 text-[11px] text-[#B7B9A7] hover:border-[#D9BD83]/60 hover:text-[#F0EBDD] md:min-h-0"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t.config.resetDefaults}</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t.nav.hideSetup}
              className="hf-tactile flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded border border-[#829477]/30 p-1 text-[#B7B9A7] hover:border-[#D9BD83]/60 hover:text-[#F0EBDD] md:min-h-0 md:min-w-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="forest-scroll flex-1 overflow-y-auto">
        {/* 1. Data Source & RV Level Preset */}
        <div className="space-y-3 border-b border-[#829477]/20 p-3.5 text-xs">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#B7B9A7]">
              {t.config.dataSourceLabel}
            </label>
            <div className="grid grid-cols-2 gap-1 rounded bg-[#111914] p-1">
              <button
                type="button"
                onClick={() => onChange((p) => ({ ...p, dataSourceMode: 'integrated' }))}
                className={`hf-tactile min-h-[40px] cursor-pointer rounded px-2 py-1.5 text-[11px] font-medium md:min-h-0 ${
                  config.dataSourceMode === 'integrated'
                    ? 'bg-[#283B2E] text-[#D9BD83] shadow-xs'
                    : 'text-[#B7B9A7] hover:text-[#F0EBDD]'
                }`}
              >
                {t.config.dataSourceIntegrated}
              </button>
              <button
                type="button"
                onClick={() => onChange((p) => ({ ...p, dataSourceMode: 'strict_catalog' }))}
                className={`hf-tactile min-h-[40px] cursor-pointer rounded px-2 py-1.5 text-[11px] font-medium md:min-h-0 ${
                  config.dataSourceMode === 'strict_catalog'
                    ? 'bg-[#283B2E] text-[#D9BD83] shadow-xs'
                    : 'text-[#B7B9A7] hover:text-[#F0EBDD]'
                }`}
              >
                {t.config.dataSourceStrict}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-[#B7B9A7]">
              {config.dataSourceMode === 'integrated' ? t.config.integratedHint : t.config.strictHint}
            </p>
            {config.dataSourceMode === 'strict_catalog' && (
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-[#F0EBDD]">
                <input
                  type="checkbox"
                  checked={config.verifiedOnly}
                  onChange={(e) => onChange((p) => ({ ...p, verifiedOnly: e.target.checked }))}
                  className="accent-[#D9BD83]"
                />
                <span>{t.config.verifiedOnlyLabel}</span>
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 border-t border-[#829477]/15 pt-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#B7B9A7]">
                {t.config.rvLevelLabel}
              </label>
              <select
                value={config.homeLevel}
                onChange={(e) => onApplyRvPreset(Number(e.target.value))}
                className="min-h-[40px] w-full rounded border border-[#829477]/35 bg-[#111914] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#F0EBDD] md:min-h-0"
              >
                {Array.from({ length: MAX_HOME_LEVEL }, (_, i) => i + 1).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    RV {t.config.levelShort}
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#B7B9A7]">
                {t.config.setupModeLabel}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded bg-[#111914] p-0.5">
                <button
                  type="button"
                  onClick={() => onApplyRvPreset(config.homeLevel)}
                  className={`min-h-[38px] cursor-pointer rounded px-1.5 py-1 text-[11px] transition-colors md:min-h-0 ${
                    config.simpleMode ? 'bg-[#283B2E] text-[#D9BD83]' : 'text-[#B7B9A7]'
                  }`}
                >
                  {t.config.simpleMode.split(' ')[0]}
                </button>
                <button
                  type="button"
                  onClick={() => onChange((p) => ({ ...p, simpleMode: false }))}
                  className={`min-h-[38px] cursor-pointer rounded px-1.5 py-1 text-[11px] transition-colors md:min-h-0 ${
                    !config.simpleMode ? 'bg-[#283B2E] text-[#D9BD83]' : 'text-[#B7B9A7]'
                  }`}
                >
                  {t.config.advancedMode.split(' ')[0]}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Owned Facilities & Tiers */}
        <SectionHeader
          id="facilities"
          title={t.config.facilitiesTitle}
          summary={
            config.simpleMode
              ? t.results.presetSummaryLabel(config.homeLevel)
              : t.results.customSetupSummaryLabel
          }
        />
        {openSection === 'facilities' && (
          <div className="space-y-3 border-b border-[#829477]/20 bg-[#141D17] p-3 text-xs">
            {FACILITY_CATEGORIES.map((category) => {
              const group = FACILITIES.filter((f) => f.category === category);
              return (
                <div key={category} className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#D9BD83]">{category}</div>
                  {group.map((fac) => {
                    const tiers = config.facilities[fac.name] ?? [{ count: 0, level: 1 }];
                    const maxLvl = Math.max(1, ...Object.keys(fac.unlocks).map(Number));
                    return (
                      <div
                        key={fac.name}
                        className="rounded border border-[#829477]/15 bg-[#18221C] px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-[#F0EBDD]" title={fac.tooltip}>
                            {getFacilityLabel(fac.name)}
                          </span>
                          {fac.hasLevels !== false && (
                            <button
                              type="button"
                              onClick={() =>
                                onChange((prev) => ({
                                  ...prev,
                                  simpleMode: false,
                                  facilities: {
                                    ...prev.facilities,
                                    [fac.name]: [
                                      ...(prev.facilities[fac.name] ?? []),
                                      { count: 1, level: 1 },
                                    ],
                                  },
                                }))
                              }
                              className="cursor-pointer text-[11px] text-[#D9BD83] hover:underline"
                            >
                              {t.config.addTier}
                            </button>
                          )}
                        </div>
                        <div className="mt-1.5 space-y-1">
                          {tiers.map((tier, tIdx) => (
                            <div key={tIdx} className="flex items-center gap-2">
                              <input
                                type="number"
                                min={0}
                                max={60}
                                value={tier.count}
                                onChange={(e) => {
                                  const val = Math.max(0, Number(e.target.value) || 0);
                                  onChange((prev) => {
                                    const nextTiers = [...(prev.facilities[fac.name] ?? [])];
                                    nextTiers[tIdx] = { ...nextTiers[tIdx], count: val };
                                    return {
                                      ...prev,
                                      simpleMode: false,
                                      facilities: { ...prev.facilities, [fac.name]: nextTiers },
                                    };
                                  });
                                }}
                                className="w-16 rounded border border-[#829477]/30 bg-[#111914] px-2 py-1 text-right font-mono tabular-nums text-[#F0EBDD]"
                              />
                              <span className="text-[11px] text-[#B7B9A7]">{t.results.unitsWord}</span>
                              {fac.hasLevels !== false && (
                                <select
                                  value={tier.level}
                                  onChange={(e) => {
                                    const lvl = Number(e.target.value);
                                    onChange((prev) => {
                                      const nextTiers = [...(prev.facilities[fac.name] ?? [])];
                                      nextTiers[tIdx] = { ...nextTiers[tIdx], level: lvl };
                                      return {
                                        ...prev,
                                        simpleMode: false,
                                        facilities: { ...prev.facilities, [fac.name]: nextTiers },
                                      };
                                    });
                                  }}
                                  className="ml-auto rounded border border-[#829477]/30 bg-[#111914] px-2 py-1 font-mono text-[11px] tabular-nums text-[#F0EBDD]"
                                >
                                  {Array.from({ length: maxLvl }, (_, i) => i + 1).map((lvl) => (
                                    <option key={lvl} value={lvl}>
                                      {t.config.levelShort}
                                      {lvl}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {tiers.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChange((prev) => ({
                                      ...prev,
                                      simpleMode: false,
                                      facilities: {
                                        ...prev.facilities,
                                        [fac.name]: prev.facilities[fac.name].filter(
                                          (_, k) => k !== tIdx,
                                        ),
                                      },
                                    }))
                                  }
                                  className="cursor-pointer p-0.5 text-[#829477] hover:text-[#C58E72]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* 3. Upgrade Modules */}
        <SectionHeader
          id="modules"
          title={t.config.modulesTitle}
          summary={`Eco ${config.modules.ecological_module ?? 0} · Kit ${config.modules.kitchen_module ?? 0} · Det ${config.modules.resource_detector ?? 0} · Craft ${config.modules.crafting_module ?? 0}`}
        />
        {openSection === 'modules' && (
          <div className="space-y-2 border-b border-[#829477]/20 bg-[#141D17] p-3 text-xs">
            {Object.entries(t.config.moduleNames).map(([modKey, modLabel]) => (
              <div key={modKey} className="flex items-center justify-between gap-2">
                <span className="text-[#F0EBDD]">{modLabel}</span>
                <select
                  value={config.modules[modKey] ?? 0}
                  onChange={(e) => {
                    const lvl = Number(e.target.value);
                    onChange((prev) => ({
                      ...prev,
                      simpleMode: false,
                      modules: { ...prev.modules, [modKey]: lvl },
                    }));
                  }}
                  className="rounded border border-[#829477]/30 bg-[#111914] px-2.5 py-1 font-mono tabular-nums text-[#F0EBDD]"
                >
                  {Array.from({ length: 9 }, (_, i) => i).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {t.config.levelShort}
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {/* 4. Aniimo Setup & Crew Roster */}
        <SectionHeader
          id="aniimo"
          title={t.config.aniimoTitle}
          summary={t.config.aniimoModes[config.aniimoMode]}
        />
        {openSection === 'aniimo' && (
          <div className="space-y-3 border-b border-[#829477]/20 bg-[#141D17] p-3 text-xs">
            <div className="grid grid-cols-2 gap-1 rounded bg-[#111914] p-1">
              {(['best', 'minimum', 'custom', 'roster'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, aniimoMode: m }))}
                  className={`cursor-pointer rounded px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    config.aniimoMode === m
                      ? 'bg-[#283B2E] text-[#D9BD83]'
                      : 'text-[#B7B9A7] hover:text-[#F0EBDD]'
                  }`}
                >
                  {t.config.aniimoModes[m]}
                </button>
              ))}
            </div>

            {config.aniimoMode === 'best' && (
              <div className="grid grid-cols-2 gap-2">
                {ALL_ABILITIES.map((ability) => {
                  const cap = ability === 'Perfumery' ? 3 : MAX_ANIIMO_LEVEL;
                  const val = config.aniimoLevels[ability] ?? defaultLevelFor(ability);
                  return (
                    <div key={ability} className="flex items-center justify-between gap-1">
                      <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-[#F0EBDD]">
                        <AbilityElementIcon ability={ability} tone="light" className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{t.abilities[ability] ?? ability}</span>
                      </span>
                      <select
                        value={Math.min(cap, val)}
                        onChange={(e) => {
                          const lvl = Number(e.target.value);
                          onChange((prev) => ({
                            ...prev,
                            aniimoLevels: { ...prev.aniimoLevels, [ability]: lvl },
                          }));
                        }}
                        className="rounded border border-[#829477]/30 bg-[#111914] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#F0EBDD]"
                      >
                        {Array.from({ length: cap }, (_, i) => i + 1).map((lvl) => (
                          <option key={lvl} value={lvl}>
                            Lv.{lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            {config.aniimoMode === 'custom' && (
              <div className="space-y-1.5">
                {FACILITIES.filter((f) => f.hasWorker).map((fac) => {
                  const w = config.customWorkers[fac.name] ?? {
                    suitability: 1,
                    personality_bonus: false,
                  };
                  return (
                    <div
                      key={fac.name}
                      className="flex items-center justify-between gap-2 border-b border-[#829477]/15 pb-1 last:border-b-0"
                    >
                      <span className="truncate text-[11px] text-[#F0EBDD]">{getFacilityLabel(fac.name)}</span>
                      <div className="flex items-center gap-2">
                        <select
                          value={w.suitability}
                          onChange={(e) => {
                            const lvl = Number(e.target.value);
                            onChange((prev) => ({
                              ...prev,
                              customWorkers: {
                                ...prev.customWorkers,
                                [fac.name]: { ...w, suitability: lvl },
                              },
                            }));
                          }}
                          className="rounded border border-[#829477]/30 bg-[#111914] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#F0EBDD]"
                        >
                          {[1, 2, 3, 4].map((lvl) => (
                            <option key={lvl} value={lvl}>
                              Lv.{lvl}
                            </option>
                          ))}
                        </select>
                        <label className="flex cursor-pointer items-center gap-1 text-[10px] text-[#B7B9A7]">
                          <input
                            type="checkbox"
                            checked={w.personality_bonus}
                            onChange={(e) =>
                              onChange((prev) => ({
                                ...prev,
                                customWorkers: {
                                  ...prev.customWorkers,
                                  [fac.name]: { ...w, personality_bonus: e.target.checked },
                                },
                              }))
                            }
                            className="accent-[#D9BD83]"
                          />
                          +20%
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {config.aniimoMode === 'roster' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#D9BD83]">{t.config.rosterTitle}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        rosterMembers: [
                          ...prev.rosterMembers,
                          {
                            name: '',
                            count: 1,
                            abilities: { Earth: 2 },
                            personalities: [],
                          },
                        ],
                      }))
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D9BD83]/45 px-2 py-0.5 text-[11px] text-[#D9BD83] hover:bg-[#243329]"
                  >
                    <Plus className="h-3 w-3" />
                    {t.config.addMember}
                  </button>
                </div>

                {config.rosterMembers.map((member, mIdx) => (
                  <div
                    key={mIdx}
                    className="space-y-2 rounded border border-[#829477]/20 bg-[#18221C] p-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={t.config.memberNamePlaceholder}
                        value={member.name ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          onChange((prev) => {
                            const next = [...prev.rosterMembers];
                            next[mIdx] = { ...next[mIdx], name: val };
                            return { ...prev, rosterMembers: next };
                          });
                        }}
                        className="min-w-0 flex-1 rounded border border-[#829477]/30 bg-[#111914] px-2 py-1 text-[11px] text-[#F0EBDD]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={45}
                        value={member.count}
                        onChange={(e) => {
                          const cnt = Math.max(1, Number(e.target.value) || 1);
                          onChange((prev) => {
                            const next = [...prev.rosterMembers];
                            next[mIdx] = { ...next[mIdx], count: cnt };
                            return { ...prev, rosterMembers: next };
                          });
                        }}
                        className="w-12 rounded border border-[#829477]/30 bg-[#111914] px-1.5 py-1 text-right font-mono text-[11px] tabular-nums text-[#F0EBDD]"
                      />
                      {config.rosterMembers.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onChange((prev) => ({
                              ...prev,
                              rosterMembers: prev.rosterMembers.filter((_, k) => k !== mIdx),
                            }))
                          }
                          className="cursor-pointer text-[#829477] hover:text-[#C58E72]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Abilities */}
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_ABILITIES.map((ab) => {
                        const lvl = member.abilities[ab] ?? 0;
                        const cap = ab === 'Perfumery' ? 3 : MAX_ANIIMO_LEVEL;
                        return (
                          <label
                            key={ab}
                            className="flex items-center gap-1 rounded border border-[#829477]/20 bg-[#111914] px-1.5 py-0.5 text-[10px] text-[#B7B9A7]"
                          >
                            <span>{ab.slice(0, 5)}</span>
                            <select
                              value={lvl}
                              onChange={(e) => {
                                const nextLvl = Number(e.target.value);
                                onChange((prev) => {
                                  const next = [...prev.rosterMembers];
                                  const abs = { ...next[mIdx].abilities };
                                  if (nextLvl <= 0) delete abs[ab];
                                  else abs[ab] = nextLvl;
                                  next[mIdx] = { ...next[mIdx], abilities: abs };
                                  return { ...prev, rosterMembers: next };
                                });
                              }}
                              className="bg-transparent font-mono text-[10px] tabular-nums text-[#D9BD83]"
                            >
                              <option value={0}>-</option>
                              {Array.from({ length: cap }, (_, i) => i + 1).map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                    </div>

                    {/* 4 Opposed Personality Pairs */}
                    <div className="flex flex-wrap gap-1.5">
                      {PERSONALITY_PAIRS.map((pair, pIdx) => {
                        const chosen = (member.personalities ?? []).find((p) =>
                          (pair.names as readonly string[]).includes(p),
                        );
                        return (
                          <select
                            key={pIdx}
                            value={chosen ?? ''}
                            onChange={(e) => {
                              const picked = e.target.value;
                              onChange((prev) => {
                                const next = [...prev.rosterMembers];
                                const filtered = (next[mIdx].personalities ?? []).filter(
                                  (p) => !(pair.names as readonly string[]).includes(p),
                                );
                                if (picked) filtered.push(picked);
                                next[mIdx] = { ...next[mIdx], personalities: filtered };
                                return { ...prev, rosterMembers: next };
                              });
                            }}
                            className="rounded border border-[#829477]/25 bg-[#111914] px-1.5 py-0.5 text-[10px] text-[#F0EBDD]"
                          >
                            <option value="">{pair.letters.join('/')}</option>
                            {pair.names.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="text-[10px] text-[#B7B9A7]">
                  {RESIDENT_FACILITIES.map(getFacilityLabel).join(', ')} ·{' '}
                  {ENV_BUILDING_DEFAULTS.map(([b, a]) => `${getFacilityLabel(b)} (${t.abilities[a] ?? a})`).join(', ')}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. RV Level-Up Target & Stock (only when objective is upgrade_motorhome) */}
        {config.objective === 'upgrade_motorhome' && (
          <>
            <SectionHeader
              id="upgrade"
              title={t.config.rvLevelUpTitle}
              summary={
                config.levelUpTarget
                  ? `${t.config.levelUpTo}${config.levelUpTarget}`
                  : t.config.levelUpNone
              }
            />
            {openSection === 'upgrade' && (
              <div className="space-y-3 border-b border-[#829477]/20 bg-[#141D17] p-3 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#D9BD83]">
                    {t.config.rvLevelUpTitle}
                  </label>
                  <select
                    value={config.levelUpTarget ?? ''}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        levelUpTarget: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    className="w-full rounded border border-[#829477]/30 bg-[#111914] px-2.5 py-1.5 text-xs text-[#F0EBDD]"
                  >
                    {Object.keys(LEVEL_UP_COSTS).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {t.config.levelUpTo}
                        {lvl}
                      </option>
                    ))}
                  </select>

                  {levelUpCost && (
                    <div className="mt-2 space-y-1.5 rounded border border-[#829477]/20 bg-[#18221C] p-2.5">
                      <div className="text-[11px] font-semibold text-[#B7B9A7]">
                        {t.config.stockLabel}
                      </div>
                      {[
                        ['coins', levelUpCost.coins] as [string, number],
                        ...levelUpCost.items,
                      ].map(([mat, need]) => (
                        <div key={mat} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-[#F0EBDD]">
                            {formatItemDisplayName(mat, displayNames, language)} ({need.toLocaleString()})
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={config.levelUpStock[mat] ?? 0}
                            onChange={(e) => {
                              const v = Math.max(0, Number(e.target.value) || 0);
                              onChange((prev) => ({
                                ...prev,
                                levelUpStock: { ...prev.levelUpStock, [mat]: v },
                              }));
                            }}
                            className="w-24 rounded border border-[#829477]/30 bg-[#111914] px-2 py-0.5 text-right font-mono tabular-nums text-[#F0EBDD]"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* 5/6. Harvest Moon Season & Exclusions */}
        <SectionHeader
          id="season_goal"
          title={`${t.config.seasonTitle} · ${t.config.excludeTitle}`}
          summary={
            config.objective === 'accumulate_money'
              ? `${config.goalTarget.toLocaleString()} ${t.objectiveBar.coinCurrencyLabel} · ${t.results.excludedCountLabel(excludedCount)}`
              : t.results.excludedCountLabel(excludedCount)
          }
        />
        {openSection === 'season_goal' && (
          <div className="space-y-3 border-b border-[#829477]/20 bg-[#141D17] p-3 text-xs">
            <div className="space-y-2">
              {(() => {
                const eventUnlocked = config.homeLevel >= EVENT_MIN_HOME_LEVEL;
                const activeSeason = config.seasonEnabled && eventUnlocked;
                return (
                  <>
                    <label
                      className={`flex items-center gap-2 text-[11px] ${
                        eventUnlocked
                          ? 'cursor-pointer text-[#F0EBDD]'
                          : 'cursor-not-allowed text-[#9BA398]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!eventUnlocked}
                        checked={activeSeason}
                        onChange={(e) =>
                          onChange((prev) => ({ ...prev, seasonEnabled: e.target.checked }))
                        }
                        className="accent-[#D9BD83] disabled:cursor-not-allowed disabled:opacity-50"
                      />
                      <span>
                        {t.config.seasonToggle}
                        {!eventUnlocked ? ` (Nv. ${EVENT_MIN_HOME_LEVEL}+)` : ''}
                      </span>
                    </label>

                    {activeSeason && (
                      <div>
                        <label className="mb-1 block text-[11px] text-[#B7B9A7]">
                          {t.config.seasonBudgetLabel}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={DAILY_EVENT_CURRENCY_MAX}
                          placeholder={t.config.seasonBudgetUnlimited}
                          value={config.seasonCurrencyPerDay ?? ''}
                          onChange={(e) => {
                            const raw = e.target.value;
                            onChange((prev) => ({
                              ...prev,
                              seasonCurrencyPerDay:
                                raw === ''
                                  ? null
                                  : Math.max(0, Math.min(DAILY_EVENT_CURRENCY_MAX, Math.round(Number(raw) || 0))),
                            }));
                          }}
                          className="w-full rounded border border-[#829477]/30 bg-[#111914] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#F0EBDD]"
                        />
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {config.objective === 'accumulate_money' && (
              <div className="grid grid-cols-2 gap-2 border-t border-[#829477]/15 pt-2.5">
                <div>
                  <label className="mb-1 block text-[11px] text-[#B7B9A7]">
                    {t.config.goalTargetLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={config.goalTarget}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        goalTarget: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded border border-[#829477]/30 bg-[#111914] px-2 py-1 font-mono tabular-nums text-[#F0EBDD]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#B7B9A7]">
                    {t.config.goalCurrentLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={config.goalCurrent}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        goalCurrent: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded border border-[#829477]/30 bg-[#111914] px-2 py-1 font-mono tabular-nums text-[#F0EBDD]"
                  />
                </div>
              </div>
            )}

            <div className="border-t border-[#829477]/15 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#B7B9A7]">{t.config.excludeTitle}</span>
                <span className="font-mono tabular-nums text-[#D9BD83]">
                  {t.results.excludedCountLabel(excludedCount)}
                </span>
              </div>
              <input
                type="text"
                placeholder={t.config.excludeSearchPlaceholder}
                value={excludeQuery}
                onChange={(e) => setExcludeQuery(e.target.value)}
                className="mb-2 w-full rounded border border-[#829477]/30 bg-[#111914] px-2.5 py-1 text-[11px] text-[#F0EBDD]"
              />
              <div className="forest-scroll max-h-40 space-y-1 overflow-y-auto pr-1">
                {uniqueRecipeNames.slice(0, 45).map((r) => {
                  const canonId = canonicalBaseItemName(r.name);
                  const excluded = config.exclude.some((x) => canonicalBaseItemName(x) === canonId);
                  return (
                    <label
                      key={canonId}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-0.5 hover:bg-[#18221C]"
                    >
                      <span className="truncate text-[11px] text-[#F0EBDD]">
                        {formatItemDisplayName(canonId, displayNames, language)}
                      </span>
                      <input
                        type="checkbox"
                        checked={excluded}
                        onChange={() =>
                          onChange((prev) => ({
                            ...prev,
                            exclude: excluded
                              ? prev.exclude.filter((x) => canonicalBaseItemName(x) !== canonId)
                              : [...prev.exclude.filter((x) => canonicalBaseItemName(x) !== canonId), canonId],
                          }))
                        }
                        className="accent-[#D9BD83]"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
