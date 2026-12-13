import { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import type { EventCropInfo, ItemRecord } from '../../../db/types';
import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';
import { SectionBanner } from './SectionBanner';
import {
  isFoodEnergyApplicable,
  isHomePropertiesApplicable,
  NON_TRADABLE_CATEGORIES,
} from './types';

interface ItemEconomyPropertiesProps {
  draft: ItemRecord;
  eventCropInfo: { eventName: string; crop: EventCropInfo } | null;
  onChangeDraft: (patch: Partial<ItemRecord>) => void;
  t: ReviewTranslationBundle;
}

export function ItemEconomyProperties({
  draft,
  eventCropInfo,
  onChangeDraft,
  t,
}: ItemEconomyPropertiesProps) {
  const [editingEco, setEditingEco] = useState(false);
  const [editingProps, setEditingProps] = useState(false);

  const isSeed = eventCropInfo?.crop.seed_item_id === draft.id;
  const eventSeedCost = isSeed ? eventCropInfo?.crop.seed_cost ?? null : null;
  const buyPrice = draft.purchase_price ?? draft.shop_price ?? eventSeedCost;
  const sellPrice = draft.sell_price ?? null;

  const nonTradable = NON_TRADABLE_CATEGORIES.has(draft.category || '');

  const showHomeProps = isHomePropertiesApplicable(draft);
  const showFoodEnergy = isFoodEnergyApplicable(draft);

  return (
    <section
      aria-label={t.detailSheet.itemSheet.banners.economyProperties}
      className="grid h-full min-h-0 w-full grid-rows-[3.35cqw_minmax(0,1fr)]"
    >
      <SectionBanner
        title={t.detailSheet.itemSheet.banners.economyProperties}
        maxTextWidth="33.2cqw"
      />

      {/* Two-column split strictly matching ornamental vertical divider at 42.5% (~43% left / ~57% right) */}
      <div className="grid h-full min-h-0 grid-cols-[minmax(0,42.5%)_minmax(0,57.5%)]">
        {/* LEFT COLUMN (~43%): ECONOMIA — balanced vertical distribution, label above value */}
        <div className="relative min-h-0 min-w-0">
          <button
            type="button"
            onClick={() => setEditingEco((v) => !v)}
            title={
              editingEco
                ? t.detailSheet.actions.doneEditing
                : t.detailSheet.actions.editField
            }
            aria-label={
              editingEco
                ? t.detailSheet.actions.doneEditing
                : t.detailSheet.actions.editField
            }
            className={`absolute top-[0.65cqw] right-[2.2cqw] z-10 flex h-[2.15cqw] w-[2.15cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border transition-colors ${
              editingEco
                ? 'border-[#2D521E] bg-[#2D521E] text-[#FFF7E2]'
                : 'border-[#966530]/40 bg-[#F6DFB6]/85 text-[#663B18] hover:bg-[#ECD09B]'
            }`}
          >
            {editingEco ? (
              <Check className="h-[1.15cqw] w-[1.15cqw]" />
            ) : (
              <Pencil className="h-[1.05cqw] w-[1.05cqw]" />
            )}
          </button>

          <div className="parchment-scroll flex h-full min-h-0 flex-col justify-evenly gap-[0.55cqw] overflow-y-auto pl-[2.0cqw] pr-[3.6cqw] py-[0.8cqw]">
            {/* Preço de compra (exibido apenas se houver valor ou em modo de edição) */}
            {(editingEco || buyPrice != null) && (
              <div className="min-w-0 text-left">
                <span
                  className="block font-semibold leading-tight"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.buyPrice}
                </span>
                {editingEco ? (
                  <input
                    type="number"
                    min={0}
                    value={draft.purchase_price ?? draft.shop_price ?? ''}
                    placeholder="—"
                    onChange={(e) => {
                      const val =
                        e.target.value === '' ? null : Number(e.target.value);
                      onChangeDraft({ purchase_price: val, shop_price: val });
                    }}
                    className="mt-[0.15cqw] w-full rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.5cqw] py-[0.18cqw] font-bold tabular-nums"
                    style={{ fontSize: 'var(--hf-text-body)' }}
                  />
                ) : (
                  <span
                    className="mt-[0.1cqw] block font-bold leading-snug tabular-nums"
                    style={{
                      fontSize: 'var(--hf-text-body)',
                      color: 'var(--hf-parchment-ink)',
                    }}
                  >
                    {buyPrice}
                  </span>
                )}
              </div>
            )}

            {/* Preço de venda — sem caixa, bem maior e em destaque, com ícone na frente */}
            <div className="min-w-0 text-left">
              <span
                className="block font-bold uppercase tracking-[0.04em] leading-tight"
                style={{
                  fontSize: 'clamp(12px, 1.85cqw, 16px)',
                  color: '#5D3518',
                }}
              >
                {t.detailSheet.itemSheet.economyProps.sellPrice}
              </span>
              {editingEco ? (
                <div className="mt-[0.25cqw] flex items-center gap-[0.65cqw]">
                  <img
                    src="./assets/icons/ic_dfba500533699d.webp"
                    alt=""
                    className="h-[4.0cqw] w-[4.0cqw] shrink-0 object-contain"
                  />
                  <input
                    type="number"
                    min={0}
                    value={sellPrice ?? ''}
                    placeholder={t.detailSheet.states.notInformed}
                    onChange={(e) =>
                      onChangeDraft({
                        sell_price:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="min-w-0 flex-1 rounded-[0.3cqw] border border-[#8B5D30]/65 bg-[#FFFDF5] px-[0.5cqw] py-[0.18cqw] font-bold tabular-nums text-[#2C1304]"
                    style={{ fontSize: 'clamp(22px, 3.6cqw, 32px)' }}
                  />
                </div>
              ) : sellPrice != null ? (
                <div className="mt-[0.25cqw] flex items-center gap-[0.7cqw]">
                  <img
                    src="./assets/icons/ic_dfba500533699d.webp"
                    alt=""
                    className="h-[5.4cqw] w-[5.4cqw] shrink-0 object-contain"
                  />
                  <span
                    className="block font-display-book font-bold leading-none tabular-nums"
                    style={{
                      fontSize: 'clamp(36px, 6.8cqw, 62px)',
                      color: '#2C1304',
                    }}
                  >
                    {sellPrice}
                  </span>
                </div>
              ) : (
                <span
                  className="mt-[0.15cqw] block font-display-book font-bold italic leading-none tabular-nums"
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color: 'var(--hf-parchment-ink-muted)',
                  }}
                >
                  {nonTradable
                    ? t.detailSheet.states.notApplicable
                    : t.detailSheet.states.notInformed}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (~57%): PROPRIEDADES — aligned to the 4 baked horizontal ruled bands (25.1% / 20.4% / 19.9% / 34.6%) */}
        <div className="relative min-h-0 min-w-0">
          <button
            type="button"
            onClick={() => setEditingProps((v) => !v)}
            title={
              editingProps
                ? t.detailSheet.actions.doneEditing
                : t.detailSheet.actions.editField
            }
            aria-label={
              editingProps
                ? t.detailSheet.actions.doneEditing
                : t.detailSheet.actions.editField
            }
            className={`absolute top-[0.65cqw] right-[1.5cqw] z-10 flex h-[2.15cqw] w-[2.15cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border transition-colors ${
              editingProps
                ? 'border-[#2D521E] bg-[#2D521E] text-[#FFF7E2]'
                : 'border-[#966530]/40 bg-[#F6DFB6]/85 text-[#663B18] hover:bg-[#ECD09B]'
            }`}
          >
            {editingProps ? (
              <Check className="h-[1.15cqw] w-[1.15cqw]" />
            ) : (
              <Pencil className="h-[1.05cqw] w-[1.05cqw]" />
            )}
          </button>

          {editingProps ? (
            <div className="parchment-scroll grid h-full min-h-0 grid-rows-[25.1%_20.4%_19.9%_34.6%] overflow-y-auto pl-[4.0cqw] pr-[4.0cqw]">
              <div className="flex min-w-0 items-center justify-between gap-[0.8cqw] pr-[1.2cqw] text-left">
                <span
                  className="shrink-0 font-semibold leading-none"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.comfort}
                </span>
                <input
                  type="number"
                  min={0}
                  value={draft.comfort ?? ''}
                  placeholder={t.detailSheet.states.notInformed}
                  onChange={(e) =>
                    onChangeDraft({
                      comfort:
                        e.target.value === ''
                          ? null
                          : Number(e.target.value),
                    })
                  }
                  className="w-[10cqw] min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.45cqw] py-[0.1cqw] font-bold tabular-nums"
                  style={{ fontSize: 'var(--hf-text-label)' }}
                />
              </div>

              <div className="flex min-w-0 items-center justify-between gap-[0.8cqw] pr-[1.2cqw] text-left">
                <span
                  className="shrink-0 font-semibold leading-none"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.load}
                </span>
                <input
                  type="number"
                  min={0}
                  value={draft.load ?? ''}
                  placeholder={t.detailSheet.states.notInformed}
                  onChange={(e) =>
                    onChangeDraft({
                      load:
                        e.target.value === ''
                          ? null
                          : Number(e.target.value),
                    })
                  }
                  className="w-[10cqw] min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.45cqw] py-[0.1cqw] font-bold tabular-nums"
                  style={{ fontSize: 'var(--hf-text-label)' }}
                />
              </div>

              <div className="flex min-w-0 items-center justify-between gap-[0.8cqw] pr-[1.2cqw] text-left">
                <span
                  className="shrink-0 font-semibold leading-none"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.placementLimit}
                </span>
                <input
                  type="number"
                  min={0}
                  value={draft.placement_limit ?? ''}
                  placeholder={t.detailSheet.states.notInformed}
                  onChange={(e) =>
                    onChangeDraft({
                      placement_limit:
                        e.target.value === ''
                          ? null
                          : Number(e.target.value),
                    })
                  }
                  className="w-[10cqw] min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.45cqw] py-[0.1cqw] font-bold tabular-nums"
                  style={{ fontSize: 'var(--hf-text-label)' }}
                />
              </div>

              <div className="flex min-w-0 items-start justify-between gap-[0.8cqw] pt-[0.55cqw] pr-[1.2cqw] text-left">
                <span
                  className="shrink-0 pt-[0.3cqw] font-semibold leading-none"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.foodEnergy}
                </span>
                <input
                  type="number"
                  min={0}
                  value={draft.food_energy ?? ''}
                  placeholder={t.detailSheet.states.notInformed}
                  onChange={(e) =>
                    onChangeDraft({
                      food_energy:
                        e.target.value === ''
                          ? null
                          : Number(e.target.value),
                    })
                  }
                  className="w-[10cqw] min-w-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.45cqw] py-[0.1cqw] font-bold tabular-nums"
                  style={{ fontSize: 'var(--hf-text-label)' }}
                />
              </div>
            </div>
          ) : showHomeProps ? (
            <div className="parchment-scroll grid h-full min-h-0 grid-rows-[25.1%_20.4%_19.9%_34.6%] overflow-y-auto pl-[4.0cqw] pr-[4.0cqw]">
              {/* Band 1: Conforto */}
              <div className="flex min-w-0 flex-col justify-center text-left">
                <span
                  className="block font-semibold leading-[1.08]"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.comfort}
                </span>
                <span
                  className={`block font-bold leading-[1.1] tabular-nums ${
                    draft.comfort == null ? 'italic' : ''
                  }`}
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color:
                      draft.comfort != null
                        ? 'var(--hf-parchment-ink)'
                        : 'var(--hf-parchment-ink-muted)',
                  }}
                >
                  {draft.comfort != null
                    ? draft.comfort
                    : t.detailSheet.states.notInformed}
                </span>
              </div>

              {/* Band 2: Carga */}
              <div className="flex min-w-0 flex-col justify-center text-left">
                <span
                  className="block font-semibold leading-[1.05]"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.load}
                </span>
                <span
                  className={`block font-bold leading-[1.1] tabular-nums ${
                    draft.load == null ? 'italic' : ''
                  }`}
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color:
                      draft.load != null
                        ? 'var(--hf-parchment-ink)'
                        : 'var(--hf-parchment-ink-muted)',
                  }}
                >
                  {draft.load != null
                    ? draft.load
                    : t.detailSheet.states.notInformed}
                </span>
              </div>

              {/* Band 3: Limite de colocação */}
              <div className="flex min-w-0 flex-col justify-center text-left">
                <span
                  className="block font-semibold leading-[1.05]"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.placementLimit}
                </span>
                <span
                  className={`block font-bold leading-[1.1] tabular-nums ${
                    draft.placement_limit == null ? 'italic' : ''
                  }`}
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color:
                      draft.placement_limit != null
                        ? 'var(--hf-parchment-ink)'
                        : 'var(--hf-parchment-ink-muted)',
                  }}
                >
                  {draft.placement_limit != null
                    ? draft.placement_limit
                    : t.detailSheet.states.notInformed}
                </span>
              </div>

              {/* Band 4: Food Energy */}
              <div className="flex min-w-0 flex-col justify-start pt-[0.4cqw] text-left">
                <span
                  className="block font-semibold leading-[1.05]"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.foodEnergy}
                </span>
                <span
                  className={`block font-bold leading-[1.1] tabular-nums ${
                    draft.food_energy == null ? 'italic' : ''
                  }`}
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color:
                      draft.food_energy != null
                        ? 'var(--hf-parchment-ink)'
                        : 'var(--hf-parchment-ink-muted)',
                  }}
                >
                  {draft.food_energy != null
                    ? draft.food_energy
                    : t.detailSheet.states.notInformed}
                </span>
              </div>
            </div>
          ) : showFoodEnergy ? (
            <div className="parchment-scroll grid h-full min-h-0 grid-rows-[25.1%_1fr] overflow-y-auto pl-[4.0cqw] pr-[4.0cqw]">
              {/* Band 1: Food Energy */}
              <div className="flex min-w-0 flex-col justify-center text-left">
                <span
                  className="block font-semibold leading-[1.12]"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.economyProps.foodEnergy}
                </span>
                <span
                  className={`block font-bold leading-[1.15] tabular-nums ${
                    draft.food_energy == null ? 'italic' : ''
                  }`}
                  style={{
                    fontSize: 'var(--hf-text-body)',
                    color:
                      draft.food_energy != null
                        ? 'var(--hf-parchment-ink)'
                        : 'var(--hf-parchment-ink-muted)',
                  }}
                >
                  {draft.food_energy != null
                    ? draft.food_energy
                    : t.detailSheet.states.notInformed}
                </span>
              </div>
              <div aria-hidden="true" />
            </div>
          ) : (
            <div className="flex h-full min-h-0 items-center justify-center pl-[4.0cqw] pr-[4.0cqw] text-center">
              <p
                className="italic leading-snug"
                style={{
                  fontSize: 'var(--hf-text-body)',
                  color: 'var(--hf-parchment-ink-muted)',
                }}
              >
                {t.detailSheet.itemSheet.economyProps.noProperties}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
