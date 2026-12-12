import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  EntityType,
  EventCropInfo,
  EventRecord,
  FacilityRecord,
  ItemRecord,
  RecipeIngredient,
  RecipeRecord,
} from '../../../db/types';
import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';
import type { LanguageCode } from '../../../i18n/translations';
import { CategoryEmblem } from '../CategoryEmblem';
import { SectionBanner } from './SectionBanner';
import {
  getLocalizedText,
  ORIGIN_MODE_KEYS,
  resolveOriginMode,
} from './types';

interface ItemAcquisitionProductionProps {
  draft: ItemRecord;
  recipeDraft: RecipeRecord | null;
  eventCropInfo: { eventName: string; crop: EventCropInfo } | null;
  linkedEvent?: EventRecord;
  itemsById: Map<string, ItemRecord>;
  allItems: ItemRecord[];
  facilitiesById: Map<string, FacilityRecord>;
  allFacilities: FacilityRecord[];
  language: LanguageCode;
  onChangeDraft: (patch: Partial<ItemRecord>) => void;
  onChangeRecipeDraft: (patch: Partial<RecipeRecord>) => void;
  onJumpToRecord: (entityType: EntityType, id: string) => void;
  t: ReviewTranslationBundle;
}

export function ItemAcquisitionProduction({
  draft,
  recipeDraft,
  eventCropInfo,
  linkedEvent,
  itemsById,
  allItems,
  facilitiesById,
  allFacilities,
  language,
  onChangeDraft,
  onChangeRecipeDraft,
  onJumpToRecord,
  t,
}: ItemAcquisitionProductionProps) {
  const [editing, setEditing] = useState(false);

  const sortedItems = useMemo(() => {
    return [...allItems].sort((a, b) =>
      getLocalizedText(a.name, language, a.id).localeCompare(
        getLocalizedText(b.name, language, b.id),
      ),
    );
  }, [allItems, language]);

  const originKey = resolveOriginMode(
    draft,
    recipeDraft ? [recipeDraft] : [],
    eventCropInfo,
  );

  function formatOriginLabel(val: string): string {
    if (!val) return t.detailSheet.states.notInformed;
    const modes = t.detailSheet.itemSheet.acquisition.modes;
    if (val in modes) {
      return modes[val as keyof typeof modes];
    }
    return val;
  }

  const isCropItem = eventCropInfo?.crop.item_id === draft.id;
  const catalogProdRecipe = draft.acquisition_production?.recipes?.[0] || null;
  const homeVariant = draft.home_production_variants?.[0] || null;

  const facilitiesByNameLower = useMemo(() => {
    const map = new Map<string, FacilityRecord>();
    for (const f of allFacilities) {
      map.set(f.name.en.toLowerCase(), f);
    }
    return map;
  }, [allFacilities]);

  const itemsByNameLower = useMemo(() => {
    const map = new Map<string, ItemRecord>();
    for (const it of allItems) {
      map.set(it.name.en.toLowerCase(), it);
    }
    return map;
  }, [allItems]);

  const rawFacilityName =
    catalogProdRecipe?.facility ||
    draft.acquisition?.facility ||
    homeVariant?.facility ||
    draft.acquisition?.sources?.[0] ||
    null;

  const matchedCatalogFacility = rawFacilityName
    ? facilitiesByNameLower.get(rawFacilityName.toLowerCase()) ||
      facilitiesById.get(rawFacilityName)
    : undefined;

  const resolvedFacilityId =
    recipeDraft?.facility_id ||
    matchedCatalogFacility?.id ||
    (isCropItem ? 'farmland' : null);

  const resolvedFacility = resolvedFacilityId
    ? facilitiesById.get(resolvedFacilityId)
    : undefined;
  const facilityLabel = resolvedFacility
    ? getLocalizedText(resolvedFacility.name, language, resolvedFacility.id)
    : resolvedFacilityId || rawFacilityName || null;

  const recipeIngredients: RecipeIngredient[] = useMemo(() => {
    if (recipeDraft?.ingredients && recipeDraft.ingredients.length > 0) {
      return recipeDraft.ingredients;
    }
    const catalogInputs =
      catalogProdRecipe?.inputs ||
      draft.acquisition?.inputs ||
      homeVariant?.inputs ||
      null;
    if (!Array.isArray(catalogInputs) || catalogInputs.length === 0) {
      return recipeDraft?.ingredients || [];
    }
    return catalogInputs.map((inp) => {
      const matched = itemsByNameLower.get((inp.item || '').toLowerCase());
      return {
        item_id: matched ? matched.id : inp.item,
        display_name: inp.item,
        quantity: inp.quantity ?? null,
      };
    });
  }, [
    recipeDraft?.ingredients,
    catalogProdRecipe?.inputs,
    draft.acquisition?.inputs,
    homeVariant?.inputs,
    itemsByNameLower,
  ]);

  const cropSeedItem =
    isCropItem && eventCropInfo
      ? itemsById.get(eventCropInfo.crop.seed_item_id)
      : undefined;

  const hasIngredients =
    recipeIngredients.length > 0 ||
    Boolean(isCropItem && eventCropInfo?.crop.seed_item_id);

  let timeDisplay: string | null = null;
  const resolvedSeconds =
    recipeDraft?.production_time_seconds ??
    draft.production_time_seconds ??
    draft.growth_time_seconds ??
    homeVariant?.growth_time_seconds ??
    null;

  if (resolvedSeconds != null) {
    timeDisplay =
      resolvedSeconds >= 60 && resolvedSeconds % 60 === 0
        ? `${resolvedSeconds / 60} ${t.detailSheet.itemSheet.acquisition.minutesShort}`
        : `${resolvedSeconds}${t.detailSheet.itemSheet.acquisition.secondsShort}`;
  } else if (recipeDraft?.workload != null) {
    timeDisplay = `${recipeDraft.workload}${recipeDraft.workload_unit ? ` ${recipeDraft.workload_unit}` : ''}`;
  } else if (eventCropInfo?.crop.growth_time_minutes != null) {
    timeDisplay = `${eventCropInfo.crop.growth_time_minutes} ${t.detailSheet.itemSheet.acquisition.minutesShort}`;
  }

  const yieldValue =
    recipeDraft?.output_quantity ??
    catalogProdRecipe?.output_quantity ??
    draft.acquisition?.output_quantity ??
    homeVariant?.output_quantity ??
    (isCropItem ? eventCropInfo?.crop.yield_per_seed ?? null : null);

  const facilityLevelReq =
    recipeDraft?.facility_level_required ??
    draft.acquisition?.facility_level ??
    catalogProdRecipe?.facility_level ??
    homeVariant?.facility_level ??
    null;

  const rvReq =
    draft.motorhome_level_required ??
    recipeDraft?.motorhome_level_required ??
    linkedEvent?.motorhome_level_required ??
    null;

  const extraReqs: string[] = [];
  if (rvReq != null) extraReqs.push(`RV Lv.${rvReq}`);
  const unlockReq =
    draft.unlock_requirement || draft.acquisition?.unlock_requirement || null;
  if (unlockReq) extraReqs.push(unlockReq);
  if (draft.acquisition?.component_upgrade_reference) {
    extraReqs.push(draft.acquisition.component_upgrade_reference);
  }
  if (recipeDraft?.module_requirement) extraReqs.push(recipeDraft.module_requirement);
  if (recipeDraft?.aniimo_work_ability) {
    extraReqs.push(
      `${recipeDraft.aniimo_work_ability}${
        recipeDraft.aniimo_ability_level_required != null
          ? ` Lv.${recipeDraft.aniimo_ability_level_required}`
          : ''
      }`,
    );
  }
  if (recipeDraft?.special_requirements) {
    extraReqs.push(recipeDraft.special_requirements);
  }
  if (recipeDraft?.environment_requirement) {
    extraReqs.push(recipeDraft.environment_requirement);
  }
  if (Array.isArray(draft.allowed_locations) && draft.allowed_locations.length > 0) {
    extraReqs.push(draft.allowed_locations.join(', '));
  }
  if (linkedEvent) {
    extraReqs.push(getLocalizedText(linkedEvent.name, language, linkedEvent.id));
  }

  const showSecondRow =
    editing ||
    hasIngredients ||
    timeDisplay != null ||
    yieldValue != null ||
    Boolean(recipeDraft) ||
    Boolean(
      eventCropInfo &&
        (isCropItem || eventCropInfo.crop.growth_time_minutes != null),
    );

  function updateIngredient(idx: number, patch: Partial<RecipeIngredient>) {
    const next = [...recipeIngredients];
    next[idx] = { ...next[idx], ...patch };
    onChangeRecipeDraft({ ingredients: next });
  }

  function removeIngredient(idx: number) {
    const next = recipeIngredients.filter((_, i) => i !== idx);
    onChangeRecipeDraft({ ingredients: next });
  }

  function addIngredient() {
    const defaultItem =
      sortedItems.find((i) => i.id !== draft.id) || sortedItems[0];
    if (!defaultItem) return;
    const next: RecipeIngredient[] = [
      ...recipeIngredients,
      {
        item_id: defaultItem.id,
        display_name: defaultItem.name.en,
        quantity: 1,
      },
    ];
    onChangeRecipeDraft({ ingredients: next });
  }

  return (
    <section
      aria-label={t.detailSheet.itemSheet.banners.acquisitionProduction}
      className="grid h-full min-h-0 w-full grid-rows-[3.35cqw_minmax(0,1fr)]"
    >
      <SectionBanner
        title={t.detailSheet.itemSheet.banners.acquisitionProduction}
        maxTextWidth="28.8cqw"
      />

      <div className="relative min-h-0">
        {/* Discreet top-right edit toggle placed outside column flow so 50/50 alignment matches baked divider at x=49.8% */}
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          title={
            editing
              ? t.detailSheet.actions.doneEditing
              : t.detailSheet.actions.editField
          }
          aria-label={
            editing
              ? t.detailSheet.actions.doneEditing
              : t.detailSheet.actions.editField
          }
          className={`absolute top-[0.55cqw] right-[1.4cqw] z-10 flex h-[2.2cqw] w-[2.2cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border transition-colors ${
            editing
              ? 'border-[#2D521E] bg-[#2D521E] text-[#FFF7E2]'
              : 'border-[#966530]/40 bg-[#F6DFB6]/85 text-[#663B18] hover:bg-[#ECD09B]'
          }`}
        >
          {editing ? (
            <Check className="h-[1.2cqw] w-[1.2cqw]" />
          ) : (
            <Pencil className="h-[1.1cqw] w-[1.1cqw]" />
          )}
        </button>

        <div className="parchment-scroll grid h-full min-h-0 grid-rows-[minmax(7.6cqw,auto)_auto_auto] content-start overflow-y-auto">
          {/* Row 1: Two columns aligned cleanly to the upper compartment above baked horizontal divider (y=37.9%) and split along vertical divider (x=49.8%) */}
          <div className="grid min-h-[7.6cqw] grid-cols-[minmax(0,50%)_minmax(0,50%)] items-start pt-[1.85cqw] pb-[0.55cqw]">
            {/* Left Area: Modo de obtenção */}
            <div className="min-w-0 pl-[1.8cqw] pr-[2.4cqw] text-left">
              <span
                className="block font-semibold leading-tight"
                style={{
                  fontSize: 'var(--hf-text-label)',
                  color: 'var(--hf-parchment-ink-secondary)',
                }}
              >
                {t.detailSheet.itemSheet.acquisition.mode}
              </span>
              {editing ? (
                <select
                  value={
                    ORIGIN_MODE_KEYS.includes(
                      originKey as (typeof ORIGIN_MODE_KEYS)[number],
                    )
                      ? originKey
                      : ''
                  }
                  onChange={(e) =>
                    onChangeDraft({ origin: e.target.value || null })
                  }
                  className="mt-[0.2cqw] w-full rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.55cqw] py-[0.2cqw] font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color: 'var(--hf-parchment-ink)',
                  }}
                >
                  <option value="">{t.detailSheet.states.notInformed}</option>
                  {ORIGIN_MODE_KEYS.map((mk) => (
                    <option key={mk} value={mk}>
                      {t.detailSheet.itemSheet.acquisition.modes[mk]}
                    </option>
                  ))}
                </select>
              ) : (
                <span
                  className={`mt-[0.2cqw] block font-bold leading-snug ${!originKey ? 'italic' : ''}`}
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color: originKey
                      ? 'var(--hf-parchment-ink)'
                      : 'var(--hf-parchment-ink-muted)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {formatOriginLabel(originKey)}
                </span>
              )}
            </div>

            {/* Right Area: Instalação */}
            <div className="min-w-0 pl-[2.2cqw] pr-[4.0cqw] text-left">
              {(facilityLabel || editing) && (
                <>
                  <span
                    className="block font-semibold leading-tight"
                    style={{
                      fontSize: 'var(--hf-text-label)',
                      color: 'var(--hf-parchment-ink-secondary)',
                    }}
                  >
                    {t.detailSheet.itemSheet.acquisition.facility}
                  </span>
                  {editing ? (
                    <select
                      value={recipeDraft?.facility_id ?? (isCropItem ? 'farmland' : '')}
                      onChange={(e) =>
                        onChangeRecipeDraft({
                          facility_id: e.target.value || null,
                        })
                      }
                      className="mt-[0.2cqw] w-full rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.55cqw] py-[0.2cqw] font-semibold"
                      style={{
                        fontSize: 'var(--hf-text-body)',
                        color: 'var(--hf-parchment-ink)',
                      }}
                    >
                      <option value="">{t.detailSheet.states.notInformed}</option>
                      {allFacilities.map((fac) => (
                        <option key={fac.id} value={fac.id}>
                          {getLocalizedText(fac.name, language, fac.id)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      disabled={!resolvedFacilityId}
                      onClick={() =>
                        resolvedFacilityId &&
                        onJumpToRecord('facility', resolvedFacilityId)
                      }
                      className="mt-[0.2cqw] flex w-full min-w-0 cursor-pointer items-center gap-[0.55cqw] text-left hover:underline disabled:cursor-default"
                    >
                      <CategoryEmblem
                        kind="facility"
                        size="sm"
                        imageUrl={resolvedFacility?.image_url}
                      />
                      <span
                        className="min-w-0 flex-1 font-bold leading-snug"
                        style={{
                          fontSize: 'var(--hf-text-body)',
                          color: 'var(--hf-parchment-ink)',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {facilityLabel}
                        {facilityLevelReq != null
                          ? ` (Lv.${facilityLevelReq})`
                          : ''}
                      </span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Row 2: Three columns (50% left of vertical divider | 25% + 25% right of vertical divider) positioned below baked horizontal divider */}
          {showSecondRow && (
            <div className="grid grid-cols-[minmax(0,50%)_minmax(0,25%)_minmax(0,25%)] items-start pt-[1.25cqw] pb-[0.4cqw]">
              {/* Col 1: Ingredientes (confined cleanly left of x=49.8% divider) */}
              <div className="min-w-0 pl-[1.8cqw] pr-[2.4cqw] text-left">
                {(hasIngredients || editing) && (
                  <>
                    <div className="flex items-center justify-between gap-[0.4cqw]">
                      <span
                        className="block font-semibold leading-tight"
                        style={{
                          fontSize: 'var(--hf-text-label)',
                          color: 'var(--hf-parchment-ink-secondary)',
                        }}
                      >
                        {t.detailSheet.itemSheet.acquisition.ingredients}
                      </span>
                      {editing && (
                        <button
                          type="button"
                          onClick={addIngredient}
                          className="inline-flex cursor-pointer items-center gap-[0.2cqw] rounded-[0.3cqw] border border-[#8B5D30]/45 bg-[#F6DFB6] px-[0.4cqw] py-[0.08cqw] font-bold text-[#4A250C] hover:bg-[#ECD09B]"
                          style={{ fontSize: 'var(--hf-text-meta)' }}
                        >
                          <Plus className="h-[1.0cqw] w-[1.0cqw]" />
                          <span>
                            {t.detailSheet.itemSheet.acquisition.addIngredient.replace(
                              /^\+\s*/,
                              '',
                            )}
                          </span>
                        </button>
                      )}
                    </div>

                    {editing ? (
                      <div className="mt-[0.2cqw] flex flex-col gap-[0.3cqw]">
                        {recipeIngredients.length === 0 ? (
                          <span
                            className="italic"
                            style={{
                              fontSize: 'var(--hf-text-label)',
                              color: 'var(--hf-parchment-ink-muted)',
                            }}
                          >
                            {t.detailSheet.itemSheet.acquisition.noIngredients}
                          </span>
                        ) : (
                          recipeIngredients.map((ing, idx) => (
                            <div
                              key={`${ing.item_id}-${idx}`}
                              className="flex items-center gap-[0.3cqw]"
                            >
                              <select
                                value={ing.item_id}
                                onChange={(e) => {
                                  const picked = itemsById.get(e.target.value);
                                  updateIngredient(idx, {
                                    item_id: e.target.value,
                                    display_name:
                                      picked?.name.en ?? e.target.value,
                                  });
                                }}
                                className="min-w-0 flex-1 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.35cqw] py-[0.15cqw] font-semibold"
                                style={{ fontSize: 'var(--hf-text-meta)' }}
                              >
                                {!itemsById.has(ing.item_id) && (
                                  <option value={ing.item_id}>
                                    {ing.display_name || ing.item_id}
                                  </option>
                                )}
                                {sortedItems.map((it) => (
                                  <option key={it.id} value={it.id}>
                                    {getLocalizedText(it.name, language, it.id)}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                min={1}
                                value={ing.quantity ?? ''}
                                onChange={(e) =>
                                  updateIngredient(idx, {
                                    quantity:
                                      e.target.value === ''
                                        ? null
                                        : Number(e.target.value),
                                  })
                                }
                                className="w-[4.6cqw] shrink-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.3cqw] py-[0.15cqw] text-center font-bold tabular-nums"
                                style={{ fontSize: 'var(--hf-text-meta)' }}
                              />
                              <button
                                type="button"
                                onClick={() => removeIngredient(idx)}
                                aria-label={t.actions.cancel}
                                className="flex h-[1.9cqw] w-[1.9cqw] shrink-0 cursor-pointer items-center justify-center rounded-[0.3cqw] border border-[#8E2418]/40 bg-[#F9E3DD] text-[#8E2418] hover:bg-[#F3C8BE]"
                              >
                                <Trash2 className="h-[1.0cqw] w-[1.0cqw]" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div className="mt-[0.2cqw] flex flex-col gap-[0.25cqw]">
                        {recipeIngredients.length > 0 ? (
                          recipeIngredients.map((ing, idx) => {
                            const ingItem = itemsById.get(ing.item_id);
                            const ingLabel = ingItem
                              ? getLocalizedText(
                                  ingItem.name,
                                  language,
                                  ingItem.id,
                                )
                              : ing.display_name || ing.item_id;
                            return (
                              <button
                                key={`${ing.item_id}-${idx}`}
                                type="button"
                                onClick={() =>
                                  ingItem && onJumpToRecord('item', ingItem.id)
                                }
                                disabled={!ingItem}
                                className="flex min-w-0 cursor-pointer items-baseline gap-[0.4cqw] text-left font-bold leading-snug hover:underline disabled:cursor-default"
                                style={{
                                  fontSize: 'var(--hf-text-body)',
                                  color: 'var(--hf-parchment-ink)',
                                }}
                              >
                                <span
                                  className="min-w-0"
                                  style={{ overflowWrap: 'anywhere' }}
                                >
                                  {ingLabel}
                                </span>
                                {ing.quantity != null && (
                                  <span
                                    className="shrink-0 rounded bg-[#8B5D30]/15 px-[0.38cqw] font-mono font-bold"
                                    style={{ fontSize: 'var(--hf-text-meta)' }}
                                  >
                                    ×{ing.quantity}
                                  </span>
                                )}
                              </button>
                            );
                          })
                        ) : (
                          isCropItem &&
                          eventCropInfo && (
                            <button
                              type="button"
                              disabled={!cropSeedItem}
                              onClick={() =>
                                cropSeedItem &&
                                onJumpToRecord('item', cropSeedItem.id)
                              }
                              className="flex min-w-0 cursor-pointer items-baseline gap-[0.4cqw] text-left font-bold leading-snug hover:underline disabled:cursor-default"
                              style={{
                                fontSize: 'var(--hf-text-body)',
                                color: 'var(--hf-parchment-ink)',
                              }}
                            >
                              <span
                                className="min-w-0"
                                style={{ overflowWrap: 'anywhere' }}
                              >
                                {cropSeedItem
                                  ? getLocalizedText(
                                      cropSeedItem.name,
                                      language,
                                      cropSeedItem.id,
                                    )
                                  : eventCropInfo.crop.seed_item_id}
                              </span>
                              <span
                                className="shrink-0 rounded bg-[#8B5D30]/15 px-[0.38cqw] font-mono font-bold"
                                style={{ fontSize: 'var(--hf-text-meta)' }}
                              >
                                ×1
                              </span>
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Col 2: Tempo de produção (starts cleanly right of x=49.8% vertical divider) */}
              <div className="min-w-0 pl-[2.2cqw] pr-[0.8cqw] text-left">
                <span
                  className="block font-semibold leading-tight"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.acquisition.craftTime}
                </span>
                {editing ? (
                  <input
                    type="number"
                    min={0}
                    placeholder="s"
                    value={recipeDraft?.production_time_seconds ?? ''}
                    onChange={(e) =>
                      onChangeRecipeDraft({
                        production_time_seconds:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="mt-[0.2cqw] w-full rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.45cqw] py-[0.18cqw] font-bold tabular-nums"
                    style={{ fontSize: 'var(--hf-text-label)' }}
                  />
                ) : (
                  <span
                    className={`mt-[0.2cqw] block font-bold leading-snug ${!timeDisplay ? 'italic' : ''}`}
                    style={{
                      fontSize: 'var(--hf-text-body)',
                      color: timeDisplay
                        ? 'var(--hf-parchment-ink)'
                        : 'var(--hf-parchment-ink-muted)',
                    }}
                  >
                    {timeDisplay || t.detailSheet.states.notInformed}
                  </span>
                )}
              </div>

              {/* Col 3: Rendimento */}
              <div className="min-w-0 pl-[0.9cqw] pr-[1.8cqw] text-left">
                <span
                  className="block font-semibold leading-tight"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.acquisition.yieldPerCycle}
                </span>
                {editing ? (
                  <input
                    type="number"
                    min={1}
                    placeholder="1"
                    value={recipeDraft?.output_quantity ?? ''}
                    onChange={(e) =>
                      onChangeRecipeDraft({
                        output_quantity:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="mt-[0.2cqw] w-full rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.45cqw] py-[0.18cqw] font-bold tabular-nums"
                    style={{ fontSize: 'var(--hf-text-label)' }}
                  />
                ) : (
                  <span
                    className={`mt-[0.2cqw] block font-bold leading-snug ${yieldValue == null ? 'italic' : ''}`}
                    style={{
                      fontSize: 'var(--hf-text-body)',
                      color:
                        yieldValue != null
                          ? 'var(--hf-parchment-ink)'
                          : 'var(--hf-parchment-ink-muted)',
                    }}
                  >
                    {yieldValue != null
                      ? `${yieldValue} ${t.detailSheet.itemSheet.acquisition.units}`
                      : t.detailSheet.states.notInformed}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Row 3: Requisitos adicionais (only shown when requirements exist or editing) */}
          {(extraReqs.length > 0 || editing) && (
            <div className="min-w-0 px-[1.8cqw] pt-[0.35cqw] pb-[0.55cqw] text-left">
              <span
                className="block font-semibold leading-tight"
                style={{
                  fontSize: 'var(--hf-text-label)',
                  color: 'var(--hf-parchment-ink-secondary)',
                }}
              >
                {t.detailSheet.itemSheet.acquisition.additionalReqs}
              </span>
              {editing ? (
                <div className="mt-[0.2cqw] grid grid-cols-2 gap-[0.5cqw] sm:grid-cols-3">
                  <input
                    type="number"
                    min={1}
                    placeholder={t.detailSheet.fields.motorhomeLevel}
                    value={draft.motorhome_level_required ?? ''}
                    onChange={(e) =>
                      onChangeDraft({
                        motorhome_level_required:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.5cqw] py-[0.18cqw]"
                    style={{ fontSize: 'var(--hf-text-meta)' }}
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder={
                      t.detailSheet.itemSheet.acquisition.facilityLevel
                    }
                    value={recipeDraft?.facility_level_required ?? ''}
                    onChange={(e) =>
                      onChangeRecipeDraft({
                        facility_level_required:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.5cqw] py-[0.18cqw]"
                    style={{ fontSize: 'var(--hf-text-meta)' }}
                  />
                  <input
                    type="text"
                    placeholder={t.detailSheet.itemSheet.acquisition.aniimoAbility}
                    value={recipeDraft?.aniimo_work_ability ?? ''}
                    onChange={(e) =>
                      onChangeRecipeDraft({
                        aniimo_work_ability: e.target.value || null,
                      })
                    }
                    className="min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.5cqw] py-[0.18cqw]"
                    style={{ fontSize: 'var(--hf-text-meta)' }}
                  />
                  <input
                    type="text"
                    placeholder={t.detailSheet.fields.unlockRequirement}
                    value={draft.unlock_requirement ?? ''}
                    onChange={(e) =>
                      onChangeDraft({
                        unlock_requirement: e.target.value || null,
                      })
                    }
                    className="col-span-2 min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.5cqw] py-[0.18cqw]"
                    style={{ fontSize: 'var(--hf-text-meta)' }}
                  />
                  <input
                    type="text"
                    placeholder={t.detailSheet.itemSheet.acquisition.specialReqs}
                    value={recipeDraft?.special_requirements ?? ''}
                    onChange={(e) =>
                      onChangeRecipeDraft({
                        special_requirements: e.target.value || null,
                      })
                    }
                    className="min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.5cqw] py-[0.18cqw]"
                    style={{ fontSize: 'var(--hf-text-meta)' }}
                  />
                </div>
              ) : (
                <p
                  className="mt-[0.18cqw] font-semibold leading-snug"
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color: 'var(--hf-parchment-ink)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {extraReqs.join(' · ')}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
