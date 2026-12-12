import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  EntityType,
  FacilityRecord,
  ItemRecord,
  ItemUsedInRecipeRef,
  RecipeRecord,
} from '../../../db/types';
import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';
import type { LanguageCode } from '../../../i18n/translations';
import { CategoryEmblem } from '../CategoryEmblem';
import { SectionBanner } from './SectionBanner';
import { getLocalizedText } from './types';

interface UsedInRecipeEntry {
  recipe: RecipeRecord;
  usedQuantity: number | null;
}

interface ItemUsedInRecipesProps {
  itemId: string;
  itemNameEn?: string;
  entries: UsedInRecipeEntry[];
  catalogUsedIn?: ItemUsedInRecipeRef[];
  itemsById: Map<string, ItemRecord>;
  allItems: ItemRecord[];
  facilitiesById: Map<string, FacilityRecord>;
  allFacilities: FacilityRecord[];
  allRecipes: RecipeRecord[];
  language: LanguageCode;
  onUpdateUsedInRecipe: (
    recipeId: string,
    patch: { quantity?: number | null; facility_id?: string | null },
  ) => void;
  onRemoveFromRecipe: (recipeId: string) => void;
  onAddToRecipe: (recipeId: string) => void;
  onJumpToRecord: (entityType: EntityType, id: string) => void;
  t: ReviewTranslationBundle;
}

export function ItemUsedInRecipes({
  itemId,
  itemNameEn,
  entries,
  catalogUsedIn = [],
  itemsById,
  allItems,
  facilitiesById,
  allFacilities,
  allRecipes,
  language,
  onUpdateUsedInRecipe,
  onRemoveFromRecipe,
  onAddToRecipe,
  onJumpToRecord,
  t,
}: ItemUsedInRecipesProps) {
  const [editing, setEditing] = useState(false);
  const [selectedNewRecipeId, setSelectedNewRecipeId] = useState('');

  const itemsByNameLower = useMemo(() => {
    const map = new Map<string, ItemRecord>();
    for (const it of allItems) {
      map.set(it.name.en.toLowerCase(), it);
    }
    return map;
  }, [allItems]);

  const facilitiesByNameLower = useMemo(() => {
    const map = new Map<string, FacilityRecord>();
    for (const fac of allFacilities) {
      map.set(fac.name.en.toLowerCase(), fac);
    }
    return map;
  }, [allFacilities]);

  const supplementalCatalogRows = useMemo(() => {
    const existingKeys = new Set<string>();
    for (const { recipe } of entries) {
      const outItem = itemsById.get(recipe.output_item_id);
      const outName = (outItem?.name.en || recipe.output_item_id).trim().toLowerCase();
      const fac = recipe.facility_id ? facilitiesById.get(recipe.facility_id) : undefined;
      const facName = (fac?.name.en || recipe.facility_id || '').trim().toLowerCase();
      existingKeys.add(`${outName}::${facName}`);
    }

    const rows: Array<{
      key: string;
      outputName: string;
      outputItem?: ItemRecord;
      usedQuantity: number | null;
      facilityName: string;
      facility?: FacilityRecord;
      facilityLevel: number | null;
    }> = [];

    for (let i = 0; i < catalogUsedIn.length; i += 1) {
      const ref = catalogUsedIn[i];
      const rawOut = (ref.output || '').trim();
      if (!rawOut) continue;
      // Clean legacy capture artifact like "Premium Jello Unlocks at Kitchen Module Level 6" if base output already exists
      const cleanOut = rawOut.split(/\s+Unlocks\s+at\s+/i)[0].trim();
      const facNameRaw = (ref.facility || '').trim();
      const key = `${cleanOut.toLowerCase()}::${facNameRaw.toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const outputItem = itemsByNameLower.get(cleanOut.toLowerCase());
      const facility = facNameRaw
        ? facilitiesByNameLower.get(facNameRaw.toLowerCase())
        : undefined;

      let qty: number | null = ref.input_quantity ?? null;
      if (qty == null && Array.isArray(ref.inputs)) {
        const targetLower = (itemNameEn || '').trim().toLowerCase();
        const match = ref.inputs.find(
          (inp) => (inp.item || '').trim().toLowerCase() === targetLower,
        );
        if (match) qty = match.quantity ?? null;
      }

      rows.push({
        key: `cat_${i}_${key}`,
        outputName: outputItem
          ? getLocalizedText(outputItem.name, language, outputItem.id)
          : cleanOut,
        outputItem,
        usedQuantity: qty,
        facilityName: facility
          ? getLocalizedText(facility.name, language, facility.id)
          : facNameRaw || t.detailSheet.states.notInformed,
        facility,
        facilityLevel: ref.facility_level ?? null,
      });
    }
    return rows;
  }, [
    entries,
    catalogUsedIn,
    itemsById,
    facilitiesById,
    itemsByNameLower,
    facilitiesByNameLower,
    itemNameEn,
    language,
    t.detailSheet.states.notInformed,
  ]);

  const usedRecipeIds = useMemo(
    () => new Set(entries.map((e) => e.recipe.id)),
    [entries],
  );

  const availableRecipesToLink = useMemo(() => {
    return allRecipes
      .filter((r) => !usedRecipeIds.has(r.id) && r.output_item_id !== itemId)
      .sort((a, b) => {
        const na = itemsById.get(a.output_item_id);
        const nb = itemsById.get(b.output_item_id);
        const la = na ? getLocalizedText(na.name, language, na.id) : a.output_item_id;
        const lb = nb ? getLocalizedText(nb.name, language, nb.id) : b.output_item_id;
        return la.localeCompare(lb);
      });
  }, [allRecipes, usedRecipeIds, itemId, itemsById, language]);

  return (
    <section
      aria-label={t.detailSheet.itemSheet.banners.usedInRecipes}
      className="grid h-full min-h-0 w-full grid-rows-[3.35cqw_minmax(0,1fr)]"
    >
      <SectionBanner
        title={t.detailSheet.itemSheet.banners.usedInRecipes}
        maxTextWidth="27.8cqw"
      />

      {/* Content Box: 2-column table aligned to template divider + discreet top-right edit button */}
      <div className="relative min-h-0">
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

        <div className="parchment-scroll h-full min-h-0 overflow-y-auto px-[1.5cqw] py-[0.35cqw] pr-[4.0cqw]">
          {entries.length === 0 && supplementalCatalogRows.length === 0 && !editing ? (
            <div className="flex h-full items-center justify-center px-[2cqw] text-center">
              <p
                className="italic"
                style={{
                  fontSize: 'var(--hf-text-body)',
                  color: 'var(--hf-parchment-ink-muted)',
                }}
              >
                {t.detailSheet.itemSheet.usedIn.emptyMessage}
              </p>
            </div>
          ) : (
            <div className="flex flex-col">
              {entries.map(({ recipe, usedQuantity }) => {
                const outputItem = itemsById.get(recipe.output_item_id);
                const outputName = outputItem
                  ? getLocalizedText(outputItem.name, language, outputItem.id)
                  : recipe.output_item_id;

                const facility = recipe.facility_id
                  ? facilitiesById.get(recipe.facility_id)
                  : undefined;
                const facilityName = facility
                  ? getLocalizedText(facility.name, language, facility.id)
                  : recipe.facility_id || t.detailSheet.states.notInformed;

                if (editing) {
                  return (
                    <div
                      key={recipe.id}
                      className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,0.95fr)] items-center gap-x-[1.8cqw] border-b border-[#8B5D30]/15 py-[0.55cqw]"
                    >
                      <div className="flex min-w-0 items-center gap-[0.55cqw]">
                        <CategoryEmblem
                          kind="item"
                          size="sm"
                          category={outputItem?.category}
                          imageUrl={outputItem?.image_url}
                        />
                        <span
                          className="min-w-0 flex-1 font-bold leading-snug"
                          style={{
                            fontSize: 'var(--hf-text-label)',
                            color: 'var(--hf-parchment-ink)',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {outputName}
                        </span>
                        <input
                          type="number"
                          min={1}
                          aria-label={t.detailSheet.itemSheet.usedIn.qtyUsed}
                          value={usedQuantity ?? ''}
                          onChange={(e) =>
                            onUpdateUsedInRecipe(recipe.id, {
                              quantity:
                                e.target.value === ''
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                          className="w-[5.0cqw] shrink-0 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.35cqw] py-[0.15cqw] text-center font-mono font-bold tabular-nums"
                          style={{ fontSize: 'var(--hf-text-meta)' }}
                        />
                      </div>

                      <div className="flex min-w-0 items-center gap-[0.45cqw]">
                        <select
                          value={recipe.facility_id || ''}
                          onChange={(e) =>
                            onUpdateUsedInRecipe(recipe.id, {
                              facility_id: e.target.value || null,
                            })
                          }
                          className="min-w-0 flex-1 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.45cqw] py-[0.18cqw] font-semibold"
                          style={{
                            fontSize: 'var(--hf-text-meta)',
                            color: 'var(--hf-parchment-ink)',
                          }}
                        >
                          <option value="">
                            {t.detailSheet.states.notInformed}
                          </option>
                          {allFacilities.map((fac) => (
                            <option key={fac.id} value={fac.id}>
                              {getLocalizedText(fac.name, language, fac.id)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => onRemoveFromRecipe(recipe.id)}
                          title={t.detailSheet.itemSheet.usedIn.removeLink}
                          aria-label={t.detailSheet.itemSheet.usedIn.removeLink}
                          className="flex h-[2.0cqw] w-[2.0cqw] shrink-0 cursor-pointer items-center justify-center rounded-[0.3cqw] border border-[#8E2418]/40 bg-[#F9E3DD] text-[#8E2418] hover:bg-[#F3C8BE]"
                        >
                          <Trash2 className="h-[1.05cqw] w-[1.05cqw]" />
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={recipe.id}
                    className="grid grid-cols-[minmax(0,1.12fr)_minmax(0,0.95fr)] items-center gap-x-[2.2cqw] py-[0.45cqw]"
                    style={{ minHeight: '6.05cqw' }}
                  >
                    {/* Left Column: Product Icon + Recipe/Product Name (wraps cleanly) + Qty */}
                    <button
                      type="button"
                      onClick={() =>
                        outputItem
                          ? onJumpToRecord('item', outputItem.id)
                          : onJumpToRecord('recipe', recipe.id)
                      }
                      className="flex min-w-0 cursor-pointer items-center gap-[0.75cqw] rounded-[0.35cqw] px-[0.4cqw] py-[0.25cqw] text-left transition-colors hover:bg-[#8B5D30]/12"
                    >
                      <CategoryEmblem
                        kind="item"
                        size="sm"
                        category={outputItem?.category}
                        imageUrl={outputItem?.image_url}
                      />
                      <span
                        className="min-w-0 flex-1 font-bold leading-snug"
                        style={{
                          fontSize: 'var(--hf-text-body)',
                          color: 'var(--hf-parchment-ink)',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {outputName}
                      </span>
                      {usedQuantity != null && (
                        <span
                          className="shrink-0 rounded border border-[#8B5D30]/35 bg-[#FBF0D8]/85 px-[0.45cqw] py-[0.05cqw] font-mono font-bold"
                          style={{
                            fontSize: 'var(--hf-text-meta)',
                            color: 'var(--hf-parchment-ink-secondary)',
                          }}
                        >
                          ×{usedQuantity}
                        </span>
                      )}
                    </button>

                    {/* Right Column: Facility Icon + Name of Facility Crafting THAT Output Product */}
                    <button
                      type="button"
                      disabled={!recipe.facility_id}
                      onClick={() =>
                        recipe.facility_id &&
                        onJumpToRecord('facility', recipe.facility_id)
                      }
                      className="ml-[1.6cqw] flex min-w-0 cursor-pointer items-center gap-[0.75cqw] rounded-[0.35cqw] px-[0.4cqw] py-[0.25cqw] text-left transition-colors hover:bg-[#8B5D30]/12 disabled:cursor-default"
                    >
                      <CategoryEmblem
                        kind="facility"
                        size="sm"
                        imageUrl={facility?.image_url}
                      />
                      <span
                        className={`min-w-0 flex-1 font-semibold leading-snug ${
                          !recipe.facility_id ? 'italic' : ''
                        }`}
                        style={{
                          fontSize: 'var(--hf-text-body)',
                          color: recipe.facility_id
                            ? 'var(--hf-parchment-ink)'
                            : 'var(--hf-parchment-ink-muted)',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {facilityName}
                      </span>
                    </button>
                  </div>
                );
              })}

              {!editing &&
                supplementalCatalogRows.map((row) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-[minmax(0,1.12fr)_minmax(0,0.95fr)] items-center gap-x-[2.2cqw] py-[0.45cqw]"
                    style={{ minHeight: '6.05cqw' }}
                  >
                    <button
                      type="button"
                      disabled={!row.outputItem}
                      onClick={() =>
                        row.outputItem &&
                        onJumpToRecord('item', row.outputItem.id)
                      }
                      className="flex min-w-0 cursor-pointer items-center gap-[0.75cqw] rounded-[0.35cqw] px-[0.4cqw] py-[0.25cqw] text-left transition-colors hover:bg-[#8B5D30]/12 disabled:cursor-default disabled:hover:bg-transparent"
                    >
                      <CategoryEmblem
                        kind="item"
                        size="sm"
                        category={row.outputItem?.category}
                        imageUrl={row.outputItem?.image_url}
                      />
                      <span
                        className="min-w-0 flex-1 font-bold leading-snug"
                        style={{
                          fontSize: 'var(--hf-text-body)',
                          color: 'var(--hf-parchment-ink)',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {row.outputName}
                      </span>
                      {row.usedQuantity != null && (
                        <span
                          className="shrink-0 rounded border border-[#8B5D30]/35 bg-[#FBF0D8]/85 px-[0.45cqw] py-[0.05cqw] font-mono font-bold"
                          style={{
                            fontSize: 'var(--hf-text-meta)',
                            color: 'var(--hf-parchment-ink-secondary)',
                          }}
                        >
                          ×{row.usedQuantity}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!row.facility}
                      onClick={() =>
                        row.facility &&
                        onJumpToRecord('facility', row.facility.id)
                      }
                      className="ml-[1.6cqw] flex min-w-0 cursor-pointer items-center gap-[0.75cqw] rounded-[0.35cqw] px-[0.4cqw] py-[0.25cqw] text-left transition-colors hover:bg-[#8B5D30]/12 disabled:cursor-default disabled:hover:bg-transparent"
                    >
                      <CategoryEmblem
                        kind="facility"
                        size="sm"
                        imageUrl={row.facility?.image_url}
                      />
                      <span
                        className="min-w-0 flex-1 font-semibold leading-snug"
                        style={{
                          fontSize: 'var(--hf-text-body)',
                          color: 'var(--hf-parchment-ink)',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {row.facilityName}
                        {row.facilityLevel != null
                          ? ` (Lv.${row.facilityLevel})`
                          : ''}
                      </span>
                    </button>
                  </div>
                ))}

              {editing && availableRecipesToLink.length > 0 && (
                <div className="mt-[0.55cqw] flex items-center gap-[0.5cqw] pt-[0.35cqw]">
                  <select
                    value={selectedNewRecipeId}
                    onChange={(e) => setSelectedNewRecipeId(e.target.value)}
                    className="min-w-0 flex-1 rounded-[0.3cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.5cqw] py-[0.22cqw] font-semibold"
                    style={{
                      fontSize: 'var(--hf-text-meta)',
                      color: 'var(--hf-parchment-ink)',
                    }}
                  >
                    <option value="">
                      {t.detailSheet.itemSheet.usedIn.selectRecipe}
                    </option>
                    {availableRecipesToLink.map((rec) => {
                      const out = itemsById.get(rec.output_item_id);
                      const label = out
                        ? getLocalizedText(out.name, language, out.id)
                        : rec.output_item_id;
                      return (
                        <option key={rec.id} value={rec.id}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedNewRecipeId}
                    onClick={() => {
                      if (!selectedNewRecipeId) return;
                      onAddToRecipe(selectedNewRecipeId);
                      setSelectedNewRecipeId('');
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-[0.3cqw] rounded-[0.3cqw] border border-[#8B5D30]/50 bg-[#EAD09B] px-[0.65cqw] py-[0.22cqw] font-bold text-[#341A09] hover:bg-[#DFBC79] disabled:cursor-not-allowed disabled:opacity-50"
                    style={{ fontSize: 'var(--hf-text-meta)' }}
                  >
                    <Plus className="h-[1.05cqw] w-[1.05cqw]" />
                    <span>{t.detailSheet.itemSheet.usedIn.addRecipeLink}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
