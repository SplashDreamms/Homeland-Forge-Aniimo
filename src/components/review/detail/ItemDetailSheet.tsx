import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type {
  EntityType,
  EventCropInfo,
  EventRecord,
  FacilityRecord,
  ItemRecord,
  RecipeRecord,
} from '../../../db/types';
import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';
import type { LanguageCode } from '../../../i18n/translations';
import { ItemAcquisitionProduction } from './ItemAcquisitionProduction';
import { ItemDescription } from './ItemDescription';
import { ItemDetailHeader } from './ItemDetailHeader';
import { ItemEconomyProperties } from './ItemEconomyProperties';
import { ItemUsedInRecipes } from './ItemUsedInRecipes';
import { SaveChangesButton } from './SaveChangesButton';
import { getLocalizedText } from './types';

const SHEET_TEMPLATE_SRC = './assets/aistudio/image_bc38b7ae.webp';

export interface UsedInRecipeRow {
  recipe: RecipeRecord;
  usedQuantity: number | null;
}

export interface ItemSheetSavePayload {
  modifiedPrimaryRecipe: RecipeRecord | null;
  isNewPrimaryRecipe: boolean;
  modifiedUsedInRecipes: RecipeRecord[];
}

interface ItemDetailSheetProps {
  draft: ItemRecord;
  events: EventRecord[];
  itemsById: Map<string, ItemRecord>;
  allItems: ItemRecord[];
  facilitiesById: Map<string, FacilityRecord>;
  allFacilities: FacilityRecord[];
  allRecipes: RecipeRecord[];
  producedByRecipes: RecipeRecord[];
  usedInRecipes: UsedInRecipeRow[];
  dirty: boolean;
  saving: boolean;
  saveError: string | null;
  savedFlash: boolean;
  language: LanguageCode;
  t: ReviewTranslationBundle;
  onChangeDraft: (patch: Partial<ItemRecord>) => void;
  onSave: (payload: ItemSheetSavePayload) => Promise<boolean>;
  onJumpToRecord: (entityType: EntityType, id: string) => void;
  onClose: () => void;
}

export function ItemDetailSheet({
  draft,
  events,
  itemsById,
  allItems,
  facilitiesById,
  allFacilities,
  allRecipes,
  producedByRecipes,
  usedInRecipes,
  dirty,
  saving,
  saveError,
  savedFlash,
  language,
  t,
  onChangeDraft,
  onSave,
  onJumpToRecord,
  onClose,
}: ItemDetailSheetProps) {
  const primaryRecipe = producedByRecipes[0] || null;
  const [recipeDraft, setRecipeDraft] = useState<RecipeRecord | null>(
    primaryRecipe ? JSON.parse(JSON.stringify(primaryRecipe)) : null,
  );
  const [isNewPrimaryRecipe, setIsNewPrimaryRecipe] = useState(false);
  const [recipeDirty, setRecipeDirty] = useState(false);

  const [usedInDrafts, setUsedInDrafts] = useState<Map<string, RecipeRecord>>(
    new Map(),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const prevItemIdRef = useRef<string>(draft.id);
  const recipeDirtyRef = useRef(false);
  recipeDirtyRef.current = recipeDirty;

  useEffect(() => {
    const itemChanged = prevItemIdRef.current !== draft.id;
    prevItemIdRef.current = draft.id;

    if (!itemChanged && recipeDirtyRef.current) {
      return;
    }

    setRecipeDraft(
      primaryRecipe ? JSON.parse(JSON.stringify(primaryRecipe)) : null,
    );
    setIsNewPrimaryRecipe(false);
    setRecipeDirty(false);
    if (itemChanged) {
      setUsedInDrafts(new Map());
      setValidationError(null);
    }
  }, [draft.id, primaryRecipe]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const linkedEvent = draft.event_id
    ? events.find((ev) => ev.id === draft.event_id)
    : undefined;

  let eventCropInfo: { eventName: string; crop: EventCropInfo } | null = null;
  for (const ev of events) {
    const found = ev.magical_crops?.find(
      (c) => c.item_id === draft.id || c.seed_item_id === draft.id,
    );
    if (found) {
      eventCropInfo = {
        eventName: getLocalizedText(ev.name, language, ev.id),
        crop: found,
      };
      break;
    }
  }

  const effectiveUsedInRecipes = useMemo<UsedInRecipeRow[]>(() => {
    const baseById = new Map<string, UsedInRecipeRow>();
    for (const row of usedInRecipes) {
      baseById.set(row.recipe.id, row);
    }

    const rows: UsedInRecipeRow[] = [];
    for (const row of usedInRecipes) {
      const overridden = usedInDrafts.get(row.recipe.id);
      if (!overridden) {
        rows.push(row);
        continue;
      }
      const matchIng = overridden.ingredients?.find(
        (ing) => ing.item_id === draft.id,
      );
      if (matchIng) {
        rows.push({
          recipe: overridden,
          usedQuantity: matchIng.quantity ?? null,
        });
      }
    }

    for (const [id, rec] of usedInDrafts.entries()) {
      if (baseById.has(id)) continue;
      const matchIng = rec.ingredients?.find((ing) => ing.item_id === draft.id);
      if (matchIng) {
        rows.push({
          recipe: rec,
          usedQuantity: matchIng.quantity ?? null,
        });
      }
    }

    return rows;
  }, [usedInRecipes, usedInDrafts, draft.id]);

  function handleChangeRecipeDraft(patch: Partial<RecipeRecord>) {
    setValidationError(null);
    setRecipeDraft((prev) => {
      if (prev) {
        return { ...prev, ...patch };
      }
      setIsNewPrimaryRecipe(true);
      return {
        id: `recipe-${draft.id}-${Date.now()}`,
        output_item_id: draft.id,
        output_quantity: 1,
        ingredients: [],
        facility_id: null,
        facility_level_required: null,
        motorhome_level_required: draft.motorhome_level_required ?? null,
        workload: null,
        production_time_seconds: null,
        aniimo_work_ability: null,
        aniimo_ability_level_required: null,
        availability: draft.availability || 'permanent',
        event_id: draft.event_id ?? null,
        ...patch,
      };
    });
    setRecipeDirty(true);
  }

  function getBaseRecipe(recipeId: string): RecipeRecord | undefined {
    const edited = usedInDrafts.get(recipeId);
    if (edited) return edited;
    return allRecipes.find((r) => r.id === recipeId);
  }

  function handleUpdateUsedInRecipe(
    recipeId: string,
    patch: { quantity?: number | null; facility_id?: string | null },
  ) {
    const base = getBaseRecipe(recipeId);
    if (!base) return;
    const cloned: RecipeRecord = JSON.parse(JSON.stringify(base));
    if (patch.facility_id !== undefined) {
      cloned.facility_id = patch.facility_id;
    }
    if (patch.quantity !== undefined && Array.isArray(cloned.ingredients)) {
      const idx = cloned.ingredients.findIndex((i) => i.item_id === draft.id);
      if (idx >= 0) {
        cloned.ingredients[idx] = {
          ...cloned.ingredients[idx],
          quantity: patch.quantity,
        };
      } else {
        // Handle unresolved legacy slug match (e.g. "magic-pumpkin" -> "mwn-magic-pumpkin")
        const rowMatch = usedInRecipes.find((r) => r.recipe.id === recipeId);
        if (rowMatch && cloned.ingredients.length > 0) {
          const fallbackIdx = cloned.ingredients.findIndex(
            (i) => !itemsById.has(i.item_id),
          );
          if (fallbackIdx >= 0) {
            cloned.ingredients[fallbackIdx] = {
              ...cloned.ingredients[fallbackIdx],
              item_id: draft.id,
              display_name: draft.name.en,
              quantity: patch.quantity,
            };
          }
        }
      }
    }
    setValidationError(null);
    setUsedInDrafts((prev) => {
      const next = new Map(prev);
      next.set(recipeId, cloned);
      return next;
    });
  }

  function handleRemoveFromRecipe(recipeId: string) {
    const base = getBaseRecipe(recipeId);
    if (!base) return;
    const cloned: RecipeRecord = JSON.parse(JSON.stringify(base));
    const currentIngredients = cloned.ingredients || [];
    const exactMatch = currentIngredients.some((i) => i.item_id === draft.id);
    cloned.ingredients = currentIngredients.filter((ing) =>
      exactMatch ? ing.item_id !== draft.id : itemsById.has(ing.item_id),
    );
    setValidationError(null);
    setUsedInDrafts((prev) => {
      const next = new Map(prev);
      next.set(recipeId, cloned);
      return next;
    });
  }

  function handleAddToRecipe(recipeId: string) {
    const base = getBaseRecipe(recipeId);
    if (!base) return;
    const cloned: RecipeRecord = JSON.parse(JSON.stringify(base));
    const currentIngredients = cloned.ingredients || [];
    if (!currentIngredients.some((i) => i.item_id === draft.id)) {
      cloned.ingredients = [
        ...currentIngredients,
        {
          item_id: draft.id,
          display_name: draft.name.en,
          quantity: 1,
        },
      ];
    }
    setValidationError(null);
    setUsedInDrafts((prev) => {
      const next = new Map(prev);
      next.set(recipeId, cloned);
      return next;
    });
  }

  const displayName = getLocalizedText(draft.name, language, draft.id);
  const combinedDirty = dirty || recipeDirty || usedInDrafts.size > 0;

  async function handleValidateAndSave() {
    if (saving) return;
    if (!draft.name.en || !draft.name.en.trim()) {
      setValidationError(t.detailSheet.itemSheet.validation.emptyName);
      return;
    }
    const numericFields = [
      draft.purchase_price,
      draft.shop_price,
      draft.sell_price,
      draft.comfort,
      draft.load,
      draft.placement_limit,
      draft.food_energy,
      draft.motorhome_level_required,
      recipeDraft?.output_quantity,
      recipeDraft?.production_time_seconds,
      recipeDraft?.facility_level_required,
    ];
    if (numericFields.some((n) => n != null && (Number.isNaN(n) || n < 0))) {
      setValidationError(t.detailSheet.itemSheet.validation.negativeNumber);
      return;
    }
    setValidationError(null);
    const ok = await onSave({
      modifiedPrimaryRecipe: recipeDirty ? recipeDraft : null,
      isNewPrimaryRecipe,
      modifiedUsedInRecipes: Array.from(usedInDrafts.values()),
    });
    if (ok) {
      setRecipeDirty(false);
      setIsNewPrimaryRecipe(false);
      setUsedInDrafts(new Map());
    }
  }

  return (
    <div
      role="region"
      aria-label={displayName}
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-end"
    >
      {/* Mobile-only backdrop */}
      <motion.div
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="pointer-events-auto fixed inset-0 bg-[#090F0B]/65 backdrop-blur-xs md:hidden"
      />

      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="hf-detail-sheet pointer-events-auto relative z-10 select-none overflow-hidden border-l-2 border-[#B88332]/70 shadow-[-12px_0_40px_rgba(0,0,0,0.72)]"
      >
        {/* Background Visual Template Image Preserved 100% Intact */}
        <img
          src={SHEET_TEMPLATE_SRC}
          alt=""
          draggable={false}
          className="pointer-events-none absolute inset-0 block h-full w-full"
        />

        {/* Structural CSS Grid Overlay aligning all 5 regions + save button */}
        <div className="hf-sheet-grid">
          <div aria-hidden="true" />

          <div className="min-h-0 min-w-0">
            <ItemDetailHeader
              draft={draft}
              events={events}
              producedByRecipes={producedByRecipes}
              usedInRecipes={effectiveUsedInRecipes.map((u) => u.recipe)}
              isEventCropOutput={eventCropInfo?.crop.item_id === draft.id}
              dirty={combinedDirty}
              savedFlash={savedFlash}
              language={language}
              onChangeDraft={(patch) => {
                setValidationError(null);
                onChangeDraft(patch);
              }}
              onClose={onClose}
              t={t}
            />
          </div>

          <div aria-hidden="true" />

          <div className="min-h-0 min-w-0">
            <ItemDescription
              draft={draft}
              language={language}
              onChangeDraft={(patch) => {
                setValidationError(null);
                onChangeDraft(patch);
              }}
              t={t}
            />
          </div>

          <div aria-hidden="true" />

          <div className="min-h-0 min-w-0">
            <ItemAcquisitionProduction
              draft={draft}
              recipeDraft={recipeDraft}
              eventCropInfo={eventCropInfo}
              linkedEvent={linkedEvent}
              itemsById={itemsById}
              allItems={allItems}
              facilitiesById={facilitiesById}
              allFacilities={allFacilities}
              language={language}
              onChangeDraft={(patch) => {
                setValidationError(null);
                onChangeDraft(patch);
              }}
              onChangeRecipeDraft={handleChangeRecipeDraft}
              onJumpToRecord={onJumpToRecord}
              t={t}
            />
          </div>

          <div aria-hidden="true" />

          <div className="min-h-0 min-w-0">
            <ItemUsedInRecipes
              itemId={draft.id}
              itemNameEn={draft.name.en}
              entries={effectiveUsedInRecipes}
              catalogUsedIn={draft.used_in_recipes || []}
              itemsById={itemsById}
              allItems={allItems}
              facilitiesById={facilitiesById}
              allFacilities={allFacilities}
              allRecipes={allRecipes}
              language={language}
              onUpdateUsedInRecipe={handleUpdateUsedInRecipe}
              onRemoveFromRecipe={handleRemoveFromRecipe}
              onAddToRecipe={handleAddToRecipe}
              onJumpToRecord={onJumpToRecord}
              t={t}
            />
          </div>

          <div aria-hidden="true" />

          <div className="min-h-0 min-w-0">
            <ItemEconomyProperties
              draft={draft}
              eventCropInfo={eventCropInfo}
              onChangeDraft={(patch) => {
                setValidationError(null);
                onChangeDraft(patch);
              }}
              t={t}
            />
          </div>

          <div aria-hidden="true" />

          <div className="min-h-0 min-w-0">
            <SaveChangesButton
              dirty={combinedDirty}
              saving={saving}
              savedFlash={savedFlash}
              validationError={validationError || saveError}
              onSave={handleValidateAndSave}
              t={t}
            />
          </div>

          <div aria-hidden="true" />
        </div>
      </motion.aside>
    </div>
  );
}
