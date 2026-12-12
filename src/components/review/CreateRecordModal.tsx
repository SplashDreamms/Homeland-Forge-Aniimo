import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Plus, Trash2 } from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import { normalizeSlug } from '../../db/auditEngine';
import type { EntityType, EventRecord, FacilityRecord, ItemRecord, RecipeIngredient, RecipeRecord } from '../../db/types';
import type { ReviewTranslationBundle } from '../../i18n/reviewTranslations';
import { buildLearnedFacilityUnlocks, normalizeFacilitySlug } from '../catalog/catalogData';

interface CreateRecordModalProps {
  open: boolean;
  entityType: EntityType;
  initialSuggestedId?: string;
  initialSuggestedName?: string;
  onClose: () => void;
  onCreated?: (entityType: EntityType, newId: string) => void;
  t: ReviewTranslationBundle;
}

const ITEM_CATEGORIES = [
  'raw_resource',
  'ingredient_or_raw_resource',
  'crop_mutation',
  'season_recipe_output',
  'season_crop_seed',
  'formula_note',
  'furniture',
  'furniture_blueprint',
  'profile_cosmetic',
  'currency_or_reward',
  'crafted_good',
  'consumable',
  'unknown',
];

const FACILITY_CATEGORIES = [
  'materials_production',
  'materials_processing',
  'item_production',
  'auxiliary',
  'aniimo_facility',
];

export function CreateRecordModal({
  open,
  entityType,
  initialSuggestedId,
  initialSuggestedName,
  onClose,
  onCreated,
  t,
}: CreateRecordModalProps) {
  const db = useDatabase();

  const [id, setId] = useState('');
  const [idManuallyEdited, setIdManuallyEdited] = useState(false);
  const [nameEn, setNameEn] = useState('');
  const [namePt, setNamePt] = useState('');
  const [nameEs, setNameEs] = useState('');
  const [category, setCategory] = useState('raw_resource');
  const [availability, setAvailability] = useState<'permanent' | 'event_limited'>('permanent');
  const [eventId, setEventId] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Recipe-specific fields
  const [outputItemId, setOutputItemId] = useState('');
  const [outputQty, setOutputQty] = useState('1');
  const [facilityId, setFacilityId] = useState('');
  const [facLevel, setFacLevel] = useState('1');
  const [rvLevel, setRvLevel] = useState('');
  const [workload, setWorkload] = useState('');
  const [craftSeconds, setCraftSeconds] = useState('');
  const [ability, setAbility] = useState('');
  const [abilityLevel, setAbilityLevel] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);

  // Facility-specific fields
  const [maxLevel, setMaxLevel] = useState('');
  const [unlockRv, setUnlockRv] = useState('1');
  const [homeAbilities, setHomeAbilities] = useState('');

  // Event-specific fields
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [storyReq, setStoryReq] = useState('');

  const learnedUnlocks = useMemo(
    () => buildLearnedFacilityUnlocks(db.recipes, db.recipeMeta),
    [db.recipes, db.recipeMeta],
  );

  const lookupLearnedRv = (fId: string, fLvStr: string): string => {
    const lv = Number(fLvStr);
    if (!fId || !Number.isFinite(lv) || lv < 1) return '';
    const rv = learnedUnlocks[normalizeFacilitySlug(fId)]?.[Math.round(lv)];
    return typeof rv === 'number' && rv >= 1 ? String(rv) : '';
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    setIdManuallyEdited(Boolean(initialSuggestedId));
    setId(initialSuggestedId || '');
    setNameEn(initialSuggestedName || '');
    setNamePt('');
    setNameEs('');
    setNotes('');
    setBuyPrice('');
    setSellPrice('');
    setEventId(db.events[0]?.id || '');

    if (entityType === 'item') {
      setCategory(initialSuggestedId?.startsWith('mwn-') ? 'season_recipe_output' : 'raw_resource');
      setAvailability(initialSuggestedId?.startsWith('mwn-') ? 'event_limited' : 'permanent');
    } else if (entityType === 'recipe') {
      const defaultFacId = db.facilities[0]?.id || '';
      setAvailability('permanent');
      setOutputItemId(db.items[0]?.id || '');
      setOutputQty('1');
      setFacilityId(defaultFacId);
      setFacLevel('1');
      setRvLevel(lookupLearnedRv(defaultFacId, '1'));
      setWorkload('');
      setCraftSeconds('');
      setAbility('');
      setAbilityLevel('');
      setIngredients([]);
    } else if (entityType === 'facility') {
      setCategory('materials_processing');
      setMaxLevel('');
      setUnlockRv('1');
      setHomeAbilities('');
    } else if (entityType === 'event') {
      setStartDate('');
      setEndDate('');
      setStoryReq('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entityType, initialSuggestedId, initialSuggestedName, db.items, db.facilities, db.events]);

  useEffect(() => {
    if (!open || idManuallyEdited) return;
    if (entityType === 'recipe') {
      const slug = normalizeSlug(`${facilityId}_${outputItemId}`).replace(/-/g, '_');
      setId(slug ? `recipe_${slug}` : '');
    } else {
      const slug = normalizeSlug(nameEn).replace(/-/g, '_');
      setId(slug);
    }
  }, [open, idManuallyEdited, entityType, nameEn, facilityId, outputItemId]);

  function validateUniqueId(candidateId: string): boolean {
    if (!candidateId.trim()) {
      setError('A unique ID is required.');
      return false;
    }
    if (entityType === 'item' && db.itemsById.has(candidateId)) {
      setError(`Item ID "${candidateId}" already exists.`);
      return false;
    }
    if (entityType === 'recipe' && db.recipesById.has(candidateId)) {
      setError(`Recipe ID "${candidateId}" already exists.`);
      return false;
    }
    if (entityType === 'facility' && db.facilitiesById.has(candidateId)) {
      setError(`Facility ID "${candidateId}" already exists.`);
      return false;
    }
    if (entityType === 'event' && db.eventsById.has(candidateId)) {
      setError(`Event ID "${candidateId}" already exists.`);
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const cleanId = id.trim();
    if (!validateUniqueId(cleanId)) return;

    if (entityType === 'item') {
      if (!nameEn.trim()) {
        setError('English name is required.');
        return;
      }
      const newItem: ItemRecord = {
        id: cleanId,
        name: {
          en: nameEn.trim(),
          'pt-BR': namePt.trim() || null,
          es: nameEs.trim() || null,
        },
        category: category || 'unknown',
        availability,
        event_id: availability === 'event_limited' ? eventId || null : null,
        purchase_price: buyPrice.trim() ? Number(buyPrice) : null,
        sell_price: sellPrice.trim() ? Number(sellPrice) : null,
        sell_currency: sellPrice.trim() ? 'coins' : null,
        data_status: 'created_in_audit_pending_verification',
        verification_status: 'created_by_user_unverified',
        source: { name: 'Manual Database Review entry' },
        notes: notes.trim() || null,
      };
      setSubmitting(true);
      try {
        const res = await db.createItem(newItem);
        if (!res.ok) {
          setError(res.error || 'Failed to save new item to items.json.');
          return;
        }
        onCreated?.('item', cleanId);
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (entityType === 'recipe') {
      if (!outputItemId) {
        setError('Output item is required.');
        return;
      }
      const newRecipe: RecipeRecord = {
        id: cleanId,
        output_item_id: outputItemId,
        output_quantity: outputQty.trim() ? Number(outputQty) : null,
        ingredients: ingredients.length > 0 ? ingredients : null,
        facility_id: facilityId || null,
        facility_level_required: facLevel.trim() ? Number(facLevel) : null,
        motorhome_level_required: rvLevel.trim() ? Number(rvLevel) : null,
        workload: workload.trim() ? Number(workload) : null,
        workload_unit: workload.trim() ? 'work_units' : null,
        production_time_seconds: craftSeconds.trim() ? Number(craftSeconds) : null,
        aniimo_work_ability: ability.trim() || null,
        aniimo_ability_level_required: abilityLevel.trim() ? Number(abilityLevel) : null,
        availability,
        event_id: availability === 'event_limited' ? eventId || null : null,
        data_status: 'created_in_audit_pending_verification',
        verification_status: 'created_by_user_unverified',
        source: { name: 'Manual Database Review entry' },
        notes: notes.trim() || null,
      };
      setSubmitting(true);
      try {
        const res = await db.createRecipe(newRecipe);
        if (!res.ok) {
          setError(res.error || 'Failed to save new recipe to recipes.json.');
          return;
        }
        onCreated?.('recipe', cleanId);
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (entityType === 'facility') {
      if (!nameEn.trim()) {
        setError('Facility name is required.');
        return;
      }
      const newFacility: FacilityRecord = {
        id: cleanId,
        name: {
          en: nameEn.trim(),
          'pt-BR': namePt.trim() || null,
          es: nameEs.trim() || null,
        },
        category,
        max_level: maxLevel.trim() ? Number(maxLevel) : null,
        motorhome_unlock_level: unlockRv.trim() ? Number(unlockRv) : null,
        home_abilities: homeAbilities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        recipe_count_reference: null,
        recipe_ids: [],
        placement_capacity_by_rv: null,
        capacity: null,
        aniimo_slots: null,
        energy: null,
        data_status: 'created_in_audit_pending_verification',
        verification_status: 'created_by_user_unverified',
        source: { name: 'Manual Database Review entry' },
        notes: notes.trim() || null,
      };
      setSubmitting(true);
      try {
        const res = await db.createFacility(newFacility);
        if (!res.ok) {
          setError(res.error || 'Failed to save new facility to facilities.json.');
          return;
        }
        onCreated?.('facility', cleanId);
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (entityType === 'event') {
      if (!nameEn.trim()) {
        setError('Event name is required.');
        return;
      }
      const newEvent: EventRecord = {
        id: cleanId,
        name: {
          en: nameEn.trim(),
          'pt-BR': namePt.trim() || null,
          es: nameEs.trim() || null,
        },
        type: 'homeland_season',
        start_date: startDate.trim() || null,
        end_date_server_time: endDate.trim() || null,
        motorhome_level_required: rvLevel.trim() ? Number(rvLevel) : null,
        story_requirement: storyReq.trim() || null,
        data_status: 'created_in_audit_pending_verification',
        notes: notes.trim() || null,
      };
      setSubmitting(true);
      try {
        const res = await db.createEvent(newEvent);
        if (!res.ok) {
          setError(res.error || 'Failed to save new event to events.json.');
          return;
        }
        onCreated?.('event', cleanId);
        onClose();
      } finally {
        setSubmitting(false);
      }
    }
  }

  const titleLabel =
    entityType === 'item'
      ? t.actions.newItem
      : entityType === 'recipe'
        ? t.actions.newRecipe
        : entityType === 'facility'
          ? t.actions.newFacility
          : t.actions.newEvent;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="create-record-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1712]/80 p-4 backdrop-blur-xs"
        >
          <motion.div
            key="create-record-dialog"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#D9BD83]/30 bg-[#202D24] text-[#F0EBDD] shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#829477]/25 bg-[#202D24] px-5 py-3.5">
              <div>
                <h3 className="hf-hero-title-gold text-2xl font-black tracking-[0.04em]">{titleLabel}</h3>
                <p className="text-xs text-[#B7B9A7]">
                  New records start as In Review / Unverified until confirmed. Unknown numeric fields remain null.
                </p>
              </div>
              <motion.button
                type="button"
                onClick={onClose}
                whileHover={{ scale: 1.08, rotate: 90 }}
                whileTap={{ scale: 0.92 }}
                transition={{ duration: 0.16 }}
                className="cursor-pointer rounded-xl p-1.5 text-[#B7B9A7] hover:bg-[#334337] hover:text-[#F0EBDD]"
              >
                <X className="h-5 w-5" />
              </motion.button>
            </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-xl border border-[#C58E72]/60 bg-[#C58E72]/15 px-3.5 py-2 text-xs text-[#F0EBDD]">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                Record ID (Unique, editable)
              </label>
              <input
                type="text"
                value={id}
                onChange={(e) => {
                  setIdManuallyEdited(true);
                  setId(e.target.value);
                }}
                placeholder="e.g. spiced_pumpkin_pie"
                className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 font-mono text-xs text-[#F0EBDD] focus:border-[#D9BD83] focus:outline-none"
              />
            </div>

            {entityType !== 'recipe' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                  Name (English) *
                </label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD] focus:border-[#D9BD83] focus:outline-none"
                />
              </div>
            )}
          </div>

          {entityType !== 'recipe' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                  Name (PT-BR, leave blank if unverified)
                </label>
                <input
                  type="text"
                  value={namePt}
                  onChange={(e) => setNamePt(e.target.value)}
                  placeholder="null"
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD] placeholder-[#B7B9A7]/40 focus:border-[#D9BD83] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                  Name (ES, leave blank if unverified)
                </label>
                <input
                  type="text"
                  value={nameEs}
                  onChange={(e) => setNameEs(e.target.value)}
                  placeholder="null"
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD] placeholder-[#B7B9A7]/40 focus:border-[#D9BD83] focus:outline-none"
                />
              </div>
            </div>
          )}

          {entityType === 'item' && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-2.5 py-2 text-sm text-[#F0EBDD] focus:border-[#D9BD83] focus:outline-none"
                  >
                    {ITEM_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Availability</label>
                  <select
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as 'permanent' | 'event_limited')}
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-2.5 py-2 text-sm text-[#F0EBDD] focus:border-[#D9BD83] focus:outline-none"
                  >
                    <option value="permanent">permanent</option>
                    <option value="event_limited">event_limited</option>
                  </select>
                </div>
                {availability === 'event_limited' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Linked Event</label>
                    <select
                      value={eventId}
                      onChange={(e) => setEventId(e.target.value)}
                      className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-2.5 py-2 text-sm text-[#F0EBDD] focus:border-[#D9BD83] focus:outline-none"
                    >
                      {db.events.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.name.en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                    Purchase Price (blank = null)
                  </label>
                  <input
                    type="number"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value)}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD] placeholder-[#B7B9A7]/40 focus:border-[#D9BD83] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                    Sell Price (blank = null)
                  </label>
                  <input
                    type="number"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD] placeholder-[#B7B9A7]/40 focus:border-[#D9BD83] focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {entityType === 'recipe' && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                    Output Item *
                  </label>
                  <select
                    value={outputItemId}
                    onChange={(e) => setOutputItemId(e.target.value)}
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-2.5 py-2 text-sm text-[#F0EBDD] focus:border-[#D9BD83] focus:outline-none"
                  >
                    {db.items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name.en} ({it.id})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                    Output Qty
                  </label>
                  <input
                    type="number"
                    value={outputQty}
                    onChange={(e) => setOutputQty(e.target.value)}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Facility</label>
                  <select
                    value={facilityId}
                    onChange={(e) => {
                      const nextFac = e.target.value;
                      setFacilityId(nextFac);
                      const learnedRv = lookupLearnedRv(nextFac, facLevel);
                      if (learnedRv) setRvLevel(learnedRv);
                    }}
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-2.5 py-2 text-sm text-[#F0EBDD]"
                  >
                    {db.facilities.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name.en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Facility Lv</label>
                  <input
                    type="number"
                    value={facLevel}
                    onChange={(e) => {
                      const nextLv = e.target.value;
                      setFacLevel(nextLv);
                      const learnedRv = lookupLearnedRv(facilityId, nextLv);
                      if (learnedRv) setRvLevel(learnedRv);
                    }}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">RV Level</label>
                  <input
                    type="number"
                    value={rvLevel}
                    onChange={(e) => setRvLevel(e.target.value)}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Workload</label>
                  <input
                    type="number"
                    value={workload}
                    onChange={(e) => setWorkload(e.target.value)}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Time (s)</label>
                  <input
                    type="number"
                    value={craftSeconds}
                    onChange={(e) => setCraftSeconds(e.target.value)}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Work Ability</label>
                  <input
                    type="text"
                    value={ability}
                    onChange={(e) => setAbility(e.target.value)}
                    placeholder="e.g. Fire"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Ability Lv</label>
                  <input
                    type="number"
                    value={abilityLevel}
                    onChange={(e) => setAbilityLevel(e.target.value)}
                    placeholder="null"
                    className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#829477]/20 bg-[#18221C]/60 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#B7B9A7]">
                    Ingredients ({ingredients.length === 0 ? 'null until added' : ingredients.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setIngredients((prev) => [
                        ...prev,
                        { item_id: db.items[0]?.id || '', quantity: 1 },
                      ])
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#D9BD83]/40 px-2 py-1 text-xs text-[#D9BD83] hover:bg-[#334337]"
                  >
                    <Plus className="h-3 w-3" /> Add Ingredient
                  </button>
                </div>
                {ingredients.map((ing, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={ing.item_id}
                      onChange={(e) =>
                        setIngredients((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, item_id: e.target.value } : row)),
                        )
                      }
                      className="flex-1 rounded-xl border border-[#829477]/30 bg-[#202D24] px-2 py-1.5 text-xs text-[#F0EBDD]"
                    >
                      {db.items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name.en} ({it.id})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={ing.quantity ?? ''}
                      onChange={(e) =>
                        setIngredients((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, quantity: e.target.value ? Number(e.target.value) : null }
                              : row,
                          ),
                        )
                      }
                      className="w-20 rounded-xl border border-[#829477]/30 bg-[#202D24] px-2 py-1.5 text-xs tabular-nums text-[#F0EBDD]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setIngredients((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="cursor-pointer rounded-xl p-1 text-[#C58E72] hover:bg-[#334337]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {entityType === 'facility' && (
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-2.5 py-2 text-sm text-[#F0EBDD]"
                >
                  {FACILITY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Unlock RV Lv</label>
                <input
                  type="number"
                  value={unlockRv}
                  onChange={(e) => setUnlockRv(e.target.value)}
                  placeholder="null"
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Max Level</label>
                <input
                  type="number"
                  value={maxLevel}
                  onChange={(e) => setMaxLevel(e.target.value)}
                  placeholder="null"
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                  Accepted Home Abilities (comma-separated)
                </label>
                <input
                  type="text"
                  value={homeAbilities}
                  onChange={(e) => setHomeAbilities(e.target.value)}
                  placeholder="e.g. Fire, Wind"
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD]"
                />
              </div>
            </div>
          )}

          {entityType === 'event' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">End Date</label>
                <input
                  type="text"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">RV Level Req.</label>
                <input
                  type="number"
                  value={rvLevel}
                  onChange={(e) => setRvLevel(e.target.value)}
                  placeholder="10"
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm tabular-nums text-[#F0EBDD]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">
                  Story Requirement
                </label>
                <input
                  type="text"
                  value={storyReq}
                  onChange={(e) => setStoryReq(e.target.value)}
                  className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#B7B9A7]">Audit Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-[#829477]/30 bg-[#18221C] px-3 py-2 text-sm text-[#F0EBDD] focus:border-[#D9BD83] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#829477]/20 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#829477]/35 px-4 py-2 text-xs font-medium text-[#B7B9A7] hover:bg-[#334337] hover:text-[#F0EBDD]"
            >
              {t.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl bg-[#D9BD83] px-4 py-2 text-xs font-bold text-[#18221C] transition-colors hover:bg-[#E4C98F] disabled:cursor-wait disabled:opacity-70"
            >
              {submitting ? t.common.saving : t.actions.createRecord}
            </button>
          </div>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
