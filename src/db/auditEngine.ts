import type {
  AuditDashboardMetrics,
  AuditStatus,
  DiagnosticIssue,
  EntityAuditEvaluation,
  EntityMetrics,
  EventRecord,
  FacilityRecord,
  FieldStatus,
  ItemRecord,
  RecipeEligibility,
  RecipeRecord,
  RecordAuditMeta,
} from './types';

export function createDefaultAuditMeta(createdInAudit = false): RecordAuditMeta {
  return {
    auditStatus: 'unreviewed',
    reviewedAt: null,
    reviewedSource: '',
    sourceUrl: '',
    fieldStates: {},
    fieldsNeedingConfirmation: [],
    conflictNotes: '',
    auditNotes: '',
    createdInAudit,
    modifiedInAudit: createdInAudit,
    isFavorite: false,
  };
}

export function normalizeSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function findCandidateItemId(
  brokenId: string,
  displayName: string | null | undefined,
  itemsById: Map<string, ItemRecord>,
  allItems: ItemRecord[],
): string | undefined {
  const candidates = [
    brokenId.replace(/-/g, '_'),
    `mwn-${brokenId}`,
    brokenId.replace(/^plain-/, '').replace(/-/g, '_'),
  ];
  for (const cand of candidates) {
    if (itemsById.has(cand)) return cand;
  }
  const targetNorm = normalizeSlug(displayName || brokenId);
  const byName = allItems.find((item) => normalizeSlug(item.name.en) === targetNorm);
  if (byName) return byName.id;

  const strippedNorm = targetNorm.replace(/^plain-/, '');
  const byStripped = allItems.find((item) => normalizeSlug(item.name.en) === strippedNorm);
  return byStripped?.id;
}

export function extractPrimarySourceLabel(source: unknown): string {
  if (!source) return 'Unspecified';
  if (typeof source === 'string') return source;
  if (Array.isArray(source)) {
    const names = source
      .map((s) => (typeof s === 'object' && s && 'name' in s ? String((s as { name?: string }).name || '') : ''))
      .filter(Boolean);
    return names.length > 0 ? names.join(', ') : 'Multiple sources';
  }
  if (typeof source === 'object' && 'name' in source) {
    return String((source as { name?: string }).name || 'Source record');
  }
  return 'Source record';
}

export function extractSourceLinks(source: unknown): Array<{ name: string; url?: string; file?: string }> {
  if (!source) return [];
  if (typeof source === 'string') return [{ name: source }];
  if (Array.isArray(source)) {
    return source
      .filter((s): s is { name?: string; url?: string; file?: string } => Boolean(s && typeof s === 'object'))
      .map((s) => ({
        name: s.name || s.url || 'Source',
        url: s.url,
        file: s.file,
      }));
  }
  if (typeof source === 'object') {
    const s = source as { name?: string; url?: string; file?: string };
    return [{ name: s.name || s.url || 'Source', url: s.url, file: s.file }];
  }
  return [];
}

function deriveStatusFromMetaAndIssues(
  meta: RecordAuditMeta,
  issues: DiagnosticIssue[],
  hasMissingRequired: boolean,
  hasIncorrectField: boolean,
  hasConflict: boolean,
): AuditStatus {
  if (meta.auditStatus === 'incorrect' || hasIncorrectField) {
    return 'incorrect';
  }
  if (hasConflict || meta.conflictNotes.trim().length > 0) {
    // Conflict keeps awaiting_confirmation unless explicitly marked verified with resolution
    if (meta.auditStatus === 'verified' && !Object.values(meta.fieldStates).includes('conflict')) {
      return 'verified';
    }
    return 'awaiting_confirmation';
  }
  if (meta.auditStatus === 'awaiting_confirmation' || meta.fieldsNeedingConfirmation.length > 0) {
    return 'awaiting_confirmation';
  }
  if (meta.auditStatus === 'verified') {
    const hasPendingField = Object.values(meta.fieldStates).some(
      (s) => s === 'pending' || s === 'missing',
    );
    if (hasMissingRequired || hasPendingField) {
      return 'partially_verified';
    }
    return 'verified';
  }
  if (meta.auditStatus === 'partially_verified') {
    return 'partially_verified';
  }
  if (meta.auditStatus === 'in_review') {
    return 'in_review';
  }
  const confirmedCount = Object.values(meta.fieldStates).filter((s) => s === 'confirmed').length;
  if (confirmedCount > 0 || meta.modifiedInAudit) {
    return hasMissingRequired || issues.some((i) => i.severity === 'error')
      ? 'partially_verified'
      : 'in_review';
  }
  return 'unreviewed';
}

const NON_TRADABLE_CATEGORIES = new Set([
  'currency_or_reward',
  'profile_cosmetic',
  'formula_note',
  'furniture_blueprint',
  'quick_recipe',
]);

export function evaluateItem(
  item: ItemRecord,
  meta: RecordAuditMeta,
  recipesByOutputId: Map<string, RecipeRecord[]>,
): EntityAuditEvaluation {
  const issues: DiagnosticIssue[] = [];
  const fieldStates = meta.fieldStates;
  const values = Object.values(fieldStates);

  const hasIncorrectField = values.includes('incorrect');
  const hasConflict = values.includes('conflict') || meta.conflictNotes.trim().length > 0;

  if (!item.name.en || !item.name.en.trim()) {
    issues.push({
      code: 'missing_name_en',
      severity: 'error',
      field: 'name.en',
      label: 'Missing English name',
      detail: 'Primary English item name is empty.',
    });
  }

  if (!item.category || item.category === 'unknown') {
    issues.push({
      code: 'missing_category',
      severity: 'error',
      field: 'category',
      label: 'Unknown category',
      detail: 'Category is currently "unknown" or unset.',
    });
  }

  const hasAnyPrice =
    item.purchase_price != null || item.shop_price != null || item.sell_price != null;
  if (!hasAnyPrice && !NON_TRADABLE_CATEGORIES.has(item.category || '')) {
    issues.push({
      code: 'missing_prices',
      severity: 'warning',
      field: 'sell_price',
      label: 'Missing economy prices',
      detail: 'Both buy/shop price and sell price are null.',
    });
  }

  if (item.availability === 'event_limited' && !item.event_id) {
    issues.push({
      code: 'missing_event_link',
      severity: 'error',
      field: 'event_id',
      label: 'Missing linked event',
      detail: 'Event-limited item has no event_id reference.',
    });
  }

  const producedBy = recipesByOutputId.get(item.id) || [];
  if (producedBy.length > 0 && item.category === 'crop_mutation') {
    issues.push({
      code: 'category_recipe_mismatch',
      severity: 'warning',
      field: 'category',
      label: 'Category conflicts with recipe output',
      detail: `Categorized as "${item.category}" but produced by recipe ${producedBy[0].id}.`,
    });
  }

  let hasMissingOptional = false;
  if (!item.name['pt-BR'] || !item.name.es) {
    hasMissingOptional = true;
    issues.push({
      code: 'missing_localizations',
      severity: 'info',
      field: 'name.pt-BR',
      label: 'Missing PT-BR / ES translation',
      detail: 'Official PT-BR or ES localization has not been verified yet.',
    });
  }

  if (hasConflict && meta.conflictNotes.trim()) {
    issues.push({
      code: 'source_conflict',
      severity: 'warning',
      field: 'conflictNotes',
      label: 'Source conflict noted',
      detail: meta.conflictNotes,
    });
  }

  const hasMissingRequired = issues.some((i) => i.severity === 'error');
  const computedStatus = deriveStatusFromMetaAndIssues(
    meta,
    issues,
    hasMissingRequired,
    hasIncorrectField,
    hasConflict,
  );

  return {
    computedStatus,
    hasMissingRequired,
    hasMissingOptional,
    hasIncorrectField,
    hasConflict,
    hasBrokenRef: false,
    needsAttention:
      computedStatus !== 'verified' ||
      hasMissingRequired ||
      hasIncorrectField ||
      hasConflict,
    issues,
  };
}

export function evaluateRecipe(
  recipe: RecipeRecord,
  meta: RecordAuditMeta,
  itemsById: Map<string, ItemRecord>,
  allItems: ItemRecord[],
  facilitiesById: Map<string, FacilityRecord>,
): EntityAuditEvaluation {
  const issues: DiagnosticIssue[] = [];
  const fieldStates = meta.fieldStates;
  const values = Object.values(fieldStates);

  const hasIncorrectField = values.includes('incorrect');
  const hasConflict = values.includes('conflict') || meta.conflictNotes.trim().length > 0;
  let hasBrokenRef = false;

  if (!recipe.output_item_id || !itemsById.has(recipe.output_item_id)) {
    hasBrokenRef = true;
    issues.push({
      code: 'broken_output_item',
      severity: 'error',
      field: 'output_item_id',
      label: 'Output item not found',
      detail: `Output item ID "${recipe.output_item_id || '(empty)'}" is missing from Items catalog.`,
    });
  }

  if (recipe.output_quantity == null || recipe.output_quantity <= 0) {
    issues.push({
      code: 'missing_output_quantity',
      severity: 'error',
      field: 'output_quantity',
      label: 'Missing output quantity',
      detail: 'Output quantity is null or zero; required for optimizer.',
    });
  }

  const fac = recipe.facility_id ? facilitiesById.get(recipe.facility_id) : undefined;
  if (!recipe.facility_id || !fac) {
    hasBrokenRef = true;
    issues.push({
      code: 'missing_facility',
      severity: 'error',
      field: 'facility_id',
      label: 'Missing or invalid facility',
      detail: `Facility "${recipe.facility_id || '(empty)'}" does not match Facilities catalog.`,
    });
  }

  if (recipe.facility_level_required == null) {
    issues.push({
      code: 'missing_facility_level',
      severity: 'error',
      field: 'facility_level_required',
      label: 'Missing facility level requirement',
      detail: 'Facility level required is null.',
    });
  }

  if (recipe.motorhome_level_required == null) {
    issues.push({
      code: 'missing_rv_level',
      severity: 'warning',
      field: 'motorhome_level_required',
      label: 'Missing motorhome (RV) level',
      detail: 'Motorhome level required is null (verify against RV unlock requirements).',
    });
  }

  if (recipe.workload == null && recipe.production_time_seconds == null) {
    issues.push({
      code: 'missing_workload_or_time',
      severity: 'error',
      field: 'workload',
      label: 'Missing workload & craft time',
      detail: 'Both workload and production time (seconds) are null.',
    });
  }

  if (!recipe.aniimo_work_ability) {
    issues.push({
      code: 'missing_work_ability',
      severity: 'error',
      field: 'aniimo_work_ability',
      label: 'Missing Aniimo work ability',
      detail: 'Required Aniimo work ability is null.',
    });
  }

  if (recipe.aniimo_ability_level_required == null) {
    issues.push({
      code: 'missing_ability_level',
      severity: 'warning',
      field: 'aniimo_ability_level_required',
      label: 'Missing min ability level',
      detail: 'Minimum Aniimo ability level is null.',
    });
  }

  const isGatheringStation =
    fac?.category === 'materials_production' || fac?.category === 'aniimo_facility';

  if (recipe.ingredients == null) {
    issues.push({
      code: 'missing_ingredients_null',
      severity: 'error',
      field: 'ingredients',
      label: 'Ingredients list is null',
      detail: 'Ingredient list has not been extracted or confirmed.',
    });
  } else if (recipe.ingredients.length === 0) {
    const ingredientsConfirmed = fieldStates['ingredients'] === 'confirmed';
    if (!ingredientsConfirmed) {
      issues.push({
        code: 'empty_ingredients_unconfirmed',
        severity: isGatheringStation ? 'info' : 'warning',
        field: 'ingredients',
        label: 'Zero ingredients — confirm production rule',
        detail: isGatheringStation
          ? 'Gathering/Aniimo resource station has [] inputs. Confirm field to verify no ingredients required.'
          : 'Ingredients array is empty ([]). Confirm whether zero inputs or missing data.',
      });
    }
  } else {
    recipe.ingredients.forEach((ing, idx) => {
      if (!ing.item_id || !itemsById.has(ing.item_id)) {
        hasBrokenRef = true;
        const suggestedItemId = findCandidateItemId(
          ing.item_id || '',
          ing.display_name,
          itemsById,
          allItems,
        );
        issues.push({
          code: 'broken_ingredient_ref',
          severity: 'error',
          field: 'ingredients',
          label: `Broken ingredient ref: ${ing.item_id}`,
          detail: `Ingredient "${ing.display_name || ing.item_id}" does not exist in Items catalog.`,
          suggestedItemId,
          brokenIngredientIndex: idx,
          brokenIngredientId: ing.item_id,
        });
      }
      if (ing.quantity == null || ing.quantity <= 0) {
        issues.push({
          code: 'invalid_ingredient_qty',
          severity: 'error',
          field: 'ingredients',
          label: `Missing quantity for ${ing.item_id}`,
          detail: 'Ingredient quantity must be greater than zero.',
        });
      }
    });
  }

  if (hasConflict && meta.conflictNotes.trim()) {
    issues.push({
      code: 'source_conflict',
      severity: 'warning',
      field: 'conflictNotes',
      label: 'Source conflict noted',
      detail: meta.conflictNotes,
    });
  }

  const hasMissingRequired = issues.some((i) => i.severity === 'error');
  const hasMissingOptional = issues.some((i) => i.severity === 'info' || i.severity === 'warning');
  const computedStatus = deriveStatusFromMetaAndIssues(
    meta,
    issues,
    hasMissingRequired,
    hasIncorrectField,
    hasConflict,
  );

  // Strict Optimizer Eligibility Gate:
  // Complete ingredients (non-null, all linked & qty>0), output_item_id & output_quantity > 0,
  // valid facility & facility_level_required, aniimo work ability & min level,
  // workload or production_time_seconds, no conflicts/incorrect fields, AND verified.
  const hasValidIngredients =
    Array.isArray(recipe.ingredients) &&
    recipe.ingredients.every((ing) => itemsById.has(ing.item_id) && (ing.quantity ?? 0) > 0) &&
    (recipe.ingredients.length > 0 || fieldStates['ingredients'] === 'confirmed');

  const hasCompleteProduction =
    Boolean(recipe.output_item_id && itemsById.has(recipe.output_item_id)) &&
    (recipe.output_quantity ?? 0) > 0 &&
    Boolean(fac) &&
    recipe.facility_level_required != null &&
    Boolean(recipe.aniimo_work_ability) &&
    recipe.aniimo_ability_level_required != null &&
    (recipe.workload != null || recipe.production_time_seconds != null);

  const recipeEligibility: RecipeEligibility = {
    registered: true,
    reviewed: computedStatus !== 'unreviewed',
    verified: computedStatus === 'verified',
    optimizerEligible:
      computedStatus === 'verified' &&
      hasValidIngredients &&
      hasCompleteProduction &&
      !hasIncorrectField &&
      !hasConflict &&
      !hasBrokenRef,
  };

  return {
    computedStatus,
    hasMissingRequired,
    hasMissingOptional,
    hasIncorrectField,
    hasConflict,
    hasBrokenRef,
    needsAttention: !recipeEligibility.optimizerEligible || issues.some((i) => i.severity !== 'info'),
    issues,
    recipeEligibility,
  };
}

export function evaluateFacility(
  facility: FacilityRecord,
  meta: RecordAuditMeta,
  linkedRecipes: RecipeRecord[],
): EntityAuditEvaluation {
  const issues: DiagnosticIssue[] = [];
  const values = Object.values(meta.fieldStates);
  const hasIncorrectField = values.includes('incorrect');
  const hasConflict = values.includes('conflict') || meta.conflictNotes.trim().length > 0;

  if (!facility.name.en || !facility.name.en.trim()) {
    issues.push({
      code: 'missing_facility_name',
      severity: 'error',
      field: 'name.en',
      label: 'Missing facility name',
      detail: 'English facility name is empty.',
    });
  }

  if (facility.motorhome_unlock_level == null && !facility.module_unlock_requirement) {
    issues.push({
      code: 'missing_unlock_req',
      severity: 'error',
      field: 'motorhome_unlock_level',
      label: 'Missing unlock requirement',
      detail: 'Both motorhome_unlock_level and module_unlock_requirement are null.',
    });
  } else if (facility.motorhome_unlock_level == null) {
    issues.push({
      code: 'missing_rv_unlock_level',
      severity: 'warning',
      field: 'motorhome_unlock_level',
      label: 'Module-gated RV unlock',
      detail: `Unlocks via module (${facility.module_unlock_requirement}); RV level is null.`,
    });
  }

  if (facility.max_level == null) {
    issues.push({
      code: 'missing_max_level',
      severity: 'warning',
      field: 'max_level',
      label: 'Max level unknown',
      detail: 'max_level is null in reference table.',
    });
  }

  if (
    facility.recipe_count_reference != null &&
    linkedRecipes.length !== facility.recipe_count_reference
  ) {
    issues.push({
      code: 'recipe_count_mismatch',
      severity: 'warning',
      field: 'recipe_ids',
      label: `Recipe coverage gap (${linkedRecipes.length}/${facility.recipe_count_reference})`,
      detail: `Reference lists ${facility.recipe_count_reference} recipes, but ${linkedRecipes.length} linked recipes exist in catalog.`,
    });
  }

  if (
    facility.placement_capacity_by_rv == null ||
    facility.aniimo_slots == null ||
    facility.capacity == null
  ) {
    issues.push({
      code: 'missing_tech_specs',
      severity: 'info',
      field: 'placement_capacity_by_rv',
      label: 'Missing placement/slot specs',
      detail: 'Placement caps by RV level, slots, or production capacity are null.',
    });
  }

  const hasMissingRequired = issues.some((i) => i.severity === 'error');
  const hasMissingOptional = issues.some((i) => i.severity === 'info' || i.severity === 'warning');
  const computedStatus = deriveStatusFromMetaAndIssues(
    meta,
    issues,
    hasMissingRequired,
    hasIncorrectField,
    hasConflict,
  );

  return {
    computedStatus,
    hasMissingRequired,
    hasMissingOptional,
    hasIncorrectField,
    hasConflict,
    hasBrokenRef: false,
    needsAttention: computedStatus !== 'verified' || hasMissingRequired || hasConflict,
    issues,
  };
}

export function evaluateEvent(
  event: EventRecord,
  meta: RecordAuditMeta,
): EntityAuditEvaluation {
  const issues: DiagnosticIssue[] = [];
  const values = Object.values(meta.fieldStates);
  const hasIncorrectField = values.includes('incorrect');
  const hasSourceConflicts = (event.conflicts?.length || 0) > 0;
  const hasConflict =
    hasSourceConflicts || values.includes('conflict') || meta.conflictNotes.trim().length > 0;

  if (event.conflicts && event.conflicts.length > 0) {
    for (const c of event.conflicts) {
      issues.push({
        code: 'event_source_conflict',
        severity: 'warning',
        field: c.field,
        label: `Source conflict: ${c.field}`,
        detail: `${c.source_a} vs ${c.source_b}${c.resolution ? ` — ${c.resolution}` : ''}`,
      });
    }
  }

  if (event.timezone_note) {
    issues.push({
      code: 'timezone_verification',
      severity: 'info',
      field: 'end_date_server_time',
      label: 'Server timezone discrepancy',
      detail: event.timezone_note,
    });
  }

  const hasMissingRequired = !event.name.en || !event.start_date;
  const computedStatus = deriveStatusFromMetaAndIssues(
    meta,
    issues,
    hasMissingRequired,
    hasIncorrectField,
    hasConflict,
  );

  return {
    computedStatus,
    hasMissingRequired,
    hasMissingOptional: !event.name['pt-BR'] || !event.name.es,
    hasIncorrectField,
    hasConflict,
    hasBrokenRef: false,
    needsAttention: computedStatus !== 'verified' || hasConflict,
    issues,
  };
}

function summarizeEntityMetrics(
  evals: EntityAuditEvaluation[],
  metas: RecordAuditMeta[],
  includeOptimizerEligible = false,
): EntityMetrics {
  const total = evals.length;
  let verified = 0;
  let partiallyVerified = 0;
  let unreviewed = 0;
  let inReview = 0;
  let awaitingConfirmation = 0;
  let incorrect = 0;
  let missingRequired = 0;
  let conflicts = 0;
  let createdInAudit = 0;
  let optimizerEligible = 0;

  evals.forEach((ev, idx) => {
    const meta = metas[idx];
    switch (ev.computedStatus) {
      case 'verified':
        verified++;
        break;
      case 'partially_verified':
        partiallyVerified++;
        break;
      case 'unreviewed':
        unreviewed++;
        break;
      case 'in_review':
        inReview++;
        break;
      case 'awaiting_confirmation':
        awaitingConfirmation++;
        break;
      case 'incorrect':
        incorrect++;
        break;
    }
    if (ev.hasMissingRequired || ev.issues.some((i) => i.severity === 'warning')) {
      missingRequired++;
    }
    if (ev.hasConflict) conflicts++;
    if (meta?.createdInAudit) createdInAudit++;
    if (includeOptimizerEligible && ev.recipeEligibility?.optimizerEligible) {
      optimizerEligible++;
    }
  });

  const pending = unreviewed + inReview + awaitingConfirmation;
  const completionPct =
    total === 0 ? 0 : Math.round(((verified + partiallyVerified * 0.5) / total) * 100);

  return {
    total,
    verified,
    partiallyVerified,
    pending,
    unreviewed,
    inReview,
    awaitingConfirmation,
    incorrect,
    missingRequired,
    conflicts,
    createdInAudit,
    ...(includeOptimizerEligible ? { optimizerEligible } : {}),
    completionPct,
  };
}

export function computeDashboardMetrics(
  itemEvals: Array<{ eval: EntityAuditEvaluation; meta: RecordAuditMeta }>,
  recipeEvals: Array<{ eval: EntityAuditEvaluation; meta: RecordAuditMeta }>,
  facilityEvals: Array<{ eval: EntityAuditEvaluation; meta: RecordAuditMeta }>,
  eventEvals: Array<{ eval: EntityAuditEvaluation; meta: RecordAuditMeta }>,
): AuditDashboardMetrics {
  const items = summarizeEntityMetrics(
    itemEvals.map((x) => x.eval),
    itemEvals.map((x) => x.meta),
  );
  const recipes = summarizeEntityMetrics(
    recipeEvals.map((x) => x.eval),
    recipeEvals.map((x) => x.meta),
    true,
  );
  const facilities = summarizeEntityMetrics(
    facilityEvals.map((x) => x.eval),
    facilityEvals.map((x) => x.meta),
  );
  const events = summarizeEntityMetrics(
    eventEvals.map((x) => x.eval),
    eventEvals.map((x) => x.meta),
  );

  const allEvals = [...itemEvals, ...recipeEvals, ...facilityEvals, ...eventEvals];
  const overall = summarizeEntityMetrics(
    allEvals.map((x) => x.eval),
    allEvals.map((x) => x.meta),
  );

  const brokenIngredientRefsCount = recipeEvals.reduce(
    (sum, r) =>
      sum + r.eval.issues.filter((i) => i.code === 'broken_ingredient_ref').length,
    0,
  );

  const pendingIssuesCount = allEvals.reduce(
    (sum, r) => sum + r.eval.issues.filter((i) => i.severity !== 'info').length,
    0,
  );

  return {
    items,
    recipes,
    facilities,
    events,
    overall,
    brokenIngredientRefsCount,
    pendingIssuesCount,
  };
}
