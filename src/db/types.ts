export type EntityType = 'item' | 'recipe' | 'facility' | 'event';

export type AuditStatus =
  | 'unreviewed'
  | 'in_review'
  | 'verified'
  | 'partially_verified'
  | 'incorrect'
  | 'awaiting_confirmation';

export type FieldStatus =
  | 'confirmed'
  | 'imported'
  | 'pending'
  | 'incorrect'
  | 'missing'
  | 'conflict';

export interface LocalizedName {
  en: string;
  'pt-BR': string | null;
  es: string | null;
}

export type LocalizedText = LocalizedName;

export interface SourceRef {
  name?: string;
  url?: string;
  file?: string;
  note?: string;
}

export type ProductNature = 'raw' | 'intermediate' | 'final';

export interface ItemAcquisitionInput {
  item: string;
  quantity: number | null;
}

export interface ItemAcquisition {
  mode?: string | null;
  facility?: string | null;
  facility_level?: number | null;
  inputs?: ItemAcquisitionInput[] | null;
  sources?: string[] | null;
  output?: string | null;
  output_quantity?: number | null;
  unlock_requirement?: string | null;
  component_upgrade_reference?: string | null;
}

export interface ItemAcquisitionProductionRecipe {
  facility?: string | null;
  facility_level?: number | null;
  output?: string | null;
  output_quantity?: number | null;
  inputs?: ItemAcquisitionInput[] | null;
}

export interface ItemAcquisitionProduction {
  mode?: string | null;
  recipes?: ItemAcquisitionProductionRecipe[] | null;
}

export interface ItemHomeProductionVariant {
  source?: string | null;
  facility?: string | null;
  facility_level?: number | null;
  growth_time_seconds?: number | null;
  inputs?: ItemAcquisitionInput[] | null;
  output_quantity?: number | null;
  source_url?: string | null;
}

export interface ItemUsedInRecipeRef {
  facility?: string | null;
  facility_level?: number | null;
  output?: string | null;
  output_quantity?: number | null;
  inputs?: ItemAcquisitionInput[] | null;
  input_quantity?: number | null;
  input_item_id?: string | null;
  unlock_requirement?: string | null;
}

export interface ItemRecord {
  id: string;
  name: LocalizedName;
  category: string | null;
  category_label?: string | null;
  subcategory?: string | null;
  description?: LocalizedText | string | null;
  image_url?: string | null;
  catalog_page_url?: string | null;
  product_nature?: ProductNature | null;
  purchase_price?: number | null;
  shop_price?: number | null;
  shop_currency?: string | null;
  shop_source?: string | null;
  sell_price?: number | null;
  sell_currency?: string | null;
  origin?: string | null;
  availability: 'permanent' | 'event_limited' | string;
  event_id?: string | null;
  rarity?: string | null;
  unlock_requirement?: string | null;
  motorhome_level_required?: number | null;
  comfort?: number | null;
  load?: number | null;
  placement_limit?: number | null;
  food_energy?: number | null;
  effects?: string | null;
  allowed_locations?: string[] | null;
  identity_notes?: string[] | null;
  production_time_seconds?: number | null;
  growth_time_seconds?: number | null;
  acquisition?: ItemAcquisition | null;
  acquisition_production?: ItemAcquisitionProduction | null;
  home_production_variants?: ItemHomeProductionVariant[] | null;
  used_in_recipes?: ItemUsedInRecipeRef[] | null;
  external_sources?: SourceRef[] | null;
  data_status?: string;
  verification_status?: string;
  source?: SourceRef | SourceRef[] | string | null;
  notes?: string | null;
}

export interface RecipeIngredient {
  item_id: string;
  display_name?: string | null;
  quantity: number | null;
}

export interface RecipeByproduct {
  item_id: string;
  display_name?: string | null;
  quantity: number | null;
}

export interface SeasonOrderReward {
  weird_jelly_beans?: number | null;
  home_coins?: number | null;
  credits?: number | null;
}

export interface RecipeRecord {
  id: string;
  name?: LocalizedName | null;
  image_url?: string | null;
  output_item_id: string;
  output_quantity: number | null;
  ingredients: RecipeIngredient[] | null;
  byproduct?: RecipeByproduct | null;
  facility_id: string | null;
  facility_level_required: number | null;
  motorhome_level_required: number | null;
  workload: number | null;
  workload_unit?: string | null;
  production_time_seconds?: number | null;
  energy_required?: number | null;
  food_energy?: number | null;
  seed_cost?: number | null;
  aniimo_work_ability?: string | null;
  aniimo_ability_level_required?: number | null;
  sell_value?: number | null;
  sell_currency?: string | null;
  module_requirement?: string | null;
  method?: string | null;
  environment_requirement?: string | null;
  special_requirements?: string | null;
  restrictions?: string | null;
  availability: 'permanent' | 'event_limited' | string;
  event_id?: string | null;
  season_order?: SeasonOrderReward | null;
  data_status?: string;
  verification_status?: string;
  source?: SourceRef | SourceRef[] | string | null;
  notes?: string | null;
}

export interface FacilityRecord {
  id: string;
  name: LocalizedName;
  category: string | null;
  image_url?: string | null;
  max_level: number | null;
  motorhome_unlock_level: number | null;
  module_unlock_requirement?: string | null;
  home_abilities: string[];
  recipe_count_reference: number | null;
  recipe_ids: string[];
  placement_capacity_by_rv: Record<string, number> | string | null;
  capacity: number | null;
  aniimo_slots: number | null;
  energy: number | null;
  build_requirements?: string | null;
  upgrade_notes?: string | null;
  data_status?: string;
  verification_status?: string;
  source?: SourceRef | SourceRef[] | string | null;
  notes?: string | null;
}

export interface EventCropInfo {
  item_id: string;
  seed_item_id: string;
  seed_cost: number | null;
  seed_currency?: string | null;
  yield_per_seed: number | null;
  growth_time_minutes: number | null;
  mutations_count?: number | null;
  data_status?: string;
}

export interface EventConflict {
  field: string;
  source_a: string;
  source_b: string;
  resolution?: string;
}

export interface EventRecord {
  id: string;
  name: LocalizedName;
  type?: string;
  status_as_of?: string;
  start_date?: string | null;
  end_date_server_time?: string | null;
  timezone_note?: string | null;
  motorhome_level_required?: number | null;
  story_requirement?: string | null;
  phases?: Array<{ id: string; start: string; end: string; features: string[] }>;
  magical_crops?: EventCropInfo[];
  daily_tasks?: Array<{ task: string; weird_jelly_beans: number; additional_reward?: string; phase?: string }>;
  shop_formula_notes?: Array<{ name: string; price: number }>;
  whimsy_point_tiers?: Array<{ points: number; reward: string }>;
  data_status?: string;
  sources?: string[];
  conflicts?: EventConflict[];
  notes?: string | null;
}

export interface RecordAuditMeta {
  auditStatus: AuditStatus;
  reviewedAt: string | null;
  reviewedSource: string;
  sourceUrl: string;
  fieldStates: Record<string, FieldStatus>;
  fieldsNeedingConfirmation: string[];
  conflictNotes: string;
  auditNotes: string;
  createdInAudit: boolean;
  modifiedInAudit: boolean;
  isFavorite?: boolean;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  entityType: EntityType;
  entityId: string;
  entityName: string;
  field: string;
  previousValue: unknown;
  newValue: unknown;
  changeSource: 'manual_audit' | 'new_record' | 'restore_version' | 'quick_fix';
  note: string;
}

export interface AuditOverlayState {
  schemaVersion: number;
  auditVersion: number;
  updatedAt: string;
  itemsOverlay: Record<string, Partial<ItemRecord>>;
  recipesOverlay: Record<string, Partial<RecipeRecord>>;
  facilitiesOverlay: Record<string, Partial<FacilityRecord>>;
  eventsOverlay: Record<string, Partial<EventRecord>>;
  createdItems: ItemRecord[];
  createdRecipes: RecipeRecord[];
  createdFacilities: FacilityRecord[];
  createdEvents: EventRecord[];
  auditMeta: {
    item: Record<string, RecordAuditMeta>;
    recipe: Record<string, RecordAuditMeta>;
    facility: Record<string, RecordAuditMeta>;
    event: Record<string, RecordAuditMeta>;
  };
  history: HistoryEntry[];
}

export interface BaselineBundle {
  datasetVersion: string;
  generatedDate: string;
  manifest: Record<string, unknown>;
  items: ItemRecord[];
  recipes: RecipeRecord[];
  facilities: FacilityRecord[];
  events: EventRecord[];
}

export interface DiagnosticIssue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  field?: string;
  label: string;
  detail: string;
  suggestedItemId?: string;
  brokenIngredientIndex?: number;
  brokenIngredientId?: string;
}

export interface RecipeEligibility {
  registered: boolean;
  reviewed: boolean;
  verified: boolean;
  optimizerEligible: boolean;
}

export interface EntityAuditEvaluation {
  computedStatus: AuditStatus;
  hasMissingRequired: boolean;
  hasMissingOptional: boolean;
  hasIncorrectField: boolean;
  hasConflict: boolean;
  hasBrokenRef: boolean;
  needsAttention: boolean;
  issues: DiagnosticIssue[];
  recipeEligibility?: RecipeEligibility;
}

export interface EntityMetrics {
  total: number;
  verified: number;
  partiallyVerified: number;
  pending: number;
  unreviewed: number;
  inReview: number;
  awaitingConfirmation: number;
  incorrect: number;
  missingRequired: number;
  conflicts: number;
  createdInAudit: number;
  optimizerEligible?: number;
  completionPct: number;
}

export interface AuditDashboardMetrics {
  items: EntityMetrics;
  recipes: EntityMetrics;
  facilities: EntityMetrics;
  events: EntityMetrics;
  overall: EntityMetrics;
  brokenIngredientRefsCount: number;
  pendingIssuesCount: number;
}
