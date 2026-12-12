import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Languages,
  Pencil,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  EventRecord,
  ItemRecord,
  LocalizedName,
  ProductNature,
  RecipeRecord,
} from '../../../db/types';
import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';
import type { LanguageCode } from '../../../i18n/translations';
import { resolveEventDisplayName } from '../../../optimizer/eventCatalog';
import { CategoryEmblem } from '../CategoryEmblem';
import {
  getLocalizedText,
  PRODUCT_NATURE_OPTIONS,
  RARITY_OPTIONS,
  resolveProductNature,
} from './types';

interface ItemDetailHeaderProps {
  draft: ItemRecord;
  events: EventRecord[];
  producedByRecipes: RecipeRecord[];
  usedInRecipes: RecipeRecord[];
  isEventCropOutput: boolean;
  dirty: boolean;
  savedFlash: boolean;
  language: LanguageCode;
  onChangeDraft: (patch: Partial<ItemRecord>) => void;
  onClose: () => void;
  t: ReviewTranslationBundle;
}

export function ItemDetailHeader({
  draft,
  events,
  producedByRecipes,
  usedInRecipes,
  isEventCropOutput,
  dirty,
  savedFlash,
  language,
  onChangeDraft,
  onClose,
  t,
}: ItemDetailHeaderProps) {
  const [editingName, setEditingName] = useState(false);
  const [editingTranslations, setEditingTranslations] = useState(false);
  const [editingEvent, setEditingEvent] = useState(false);
  const [editingImage, setEditingImage] = useState(false);
  const [urlInput, setUrlInput] = useState(draft.image_url || '');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEditingName(false);
    setEditingTranslations(false);
    setEditingEvent(false);
    setEditingImage(false);
    setUrlInput(draft.image_url || '');
  }, [draft.id]);

  const displayName = getLocalizedText(draft.name, language, draft.id);
  const natureInfo = resolveProductNature(
    draft,
    producedByRecipes,
    usedInRecipes,
    isEventCropOutput,
  );

  const isEventItem =
    draft.availability === 'event_limited' || Boolean(draft.event_id);
  const linkedEventObj = draft.event_id
    ? events.find((ev) => ev.id === draft.event_id)
    : undefined;
  const isMagicalWonderNight = Boolean(
    linkedEventObj &&
      (linkedEventObj.id.toLowerCase().includes('magical_wonder_night') ||
        linkedEventObj.name.en.toLowerCase().includes('magical wonder night')),
  );
  const linkedEventLabel = linkedEventObj
    ? resolveEventDisplayName(linkedEventObj.id, language) ??
      getLocalizedText(linkedEventObj.name, language, linkedEventObj.id)
    : resolveEventDisplayName(draft.event_id, language);

  function getRarityLabel(val: string | null | undefined): string {
    if (!val) return t.detailSheet.states.notInformed;
    const key =
      val.toLowerCase() as keyof ReviewTranslationBundle['detailSheet']['itemSheet']['rarities'];
    return t.detailSheet.itemSheet.rarities[key] || val;
  }

  function handleNameInput(lang: keyof LocalizedName, val: string) {
    onChangeDraft({
      name: {
        ...draft.name,
        [lang]: lang === 'en' ? val : val || null,
      },
    });
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeDraft({ image_url: reader.result });
        setUrlInput(reader.result);
        setEditingImage(false);
      }
    };
    reader.readAsDataURL(file);
  }

  function toggleEventFlag(checked: boolean) {
    if (checked) {
      onChangeDraft({
        availability: 'event_limited',
        event_id: draft.event_id || events[0]?.id || null,
      });
    } else {
      onChangeDraft({
        availability: 'permanent',
        event_id: null,
      });
    }
  }

  return (
    <header
      aria-label={displayName}
      className="relative flex h-full w-full items-stretch gap-[2.3cqw] pl-[3.6cqw] pt-[2.2cqw] pb-[1.2cqw]"
    >
      {/* Left: Item Image Inside Reserved Golden Frame */}
      <div className="group relative flex h-[16.2cqw] w-[18.2cqw] shrink-0 items-center justify-center overflow-hidden rounded-[0.65cqw]">
        {draft.image_url ? (
          <img
            src={draft.image_url}
            alt={displayName}
            className="h-full w-full object-contain p-[0.6cqw]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-[0.45cqw] px-[0.6cqw]">
            <CategoryEmblem category={draft.category} kind="item" />
            <span
              className="text-center italic leading-tight"
              style={{
                fontSize: 'var(--hf-text-meta)',
                color: 'var(--hf-parchment-ink-muted)',
              }}
            >
              {t.detailSheet.states.noImage}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setUrlInput(draft.image_url || '');
            setEditingTranslations(false);
            setEditingEvent(false);
            setEditingImage((v) => !v);
          }}
          title={t.detailSheet.actions.changeImage}
          aria-label={t.detailSheet.actions.changeImage}
          className="absolute right-[0.45cqw] bottom-[0.45cqw] flex h-[2.4cqw] w-[2.4cqw] cursor-pointer items-center justify-center rounded-full border border-[#7E4D1F]/55 bg-[#FBF0D8]/90 text-[#4A250C] opacity-80 shadow-xs transition-opacity group-hover:opacity-100 hover:bg-[#F2D59D]"
        >
          <Camera className="h-[1.3cqw] w-[1.3cqw]" />
        </button>
      </div>

      {/* Inline Image Editor Popover */}
      {editingImage && (
        <div className="absolute top-[19cqw] left-[3.6cqw] z-30 w-[42cqw] rounded-[0.55cqw] border border-[#7E4D1F] bg-[#FBF0D8] p-[1.1cqw] shadow-lg">
          <label
            className="mb-[0.45cqw] block font-bold"
            style={{
              fontSize: 'var(--hf-text-label)',
              color: 'var(--hf-parchment-ink-secondary)',
            }}
          >
            {t.detailSheet.fields.imageUrl}
          </label>
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://..."
            className="mb-[0.75cqw] w-full rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.75cqw] py-[0.45cqw]"
            style={{
              fontSize: 'var(--hf-text-label)',
              color: 'var(--hf-parchment-ink)',
            }}
          />
          <div className="flex flex-wrap items-center gap-[0.55cqw]">
            <button
              type="button"
              onClick={() => {
                onChangeDraft({ image_url: urlInput.trim() || null });
                setEditingImage(false);
              }}
              className="cursor-pointer rounded-[0.35cqw] bg-[#24491D] px-[0.9cqw] py-[0.4cqw] font-bold text-[#FFF7E0] hover:brightness-110"
              style={{ fontSize: 'var(--hf-text-label)' }}
            >
              OK
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-[0.35cqw] rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#EAD09B] px-[0.8cqw] py-[0.4cqw] font-semibold text-[#341A09] hover:bg-[#DFBC79]"
              style={{ fontSize: 'var(--hf-text-label)' }}
            >
              <Upload className="h-[1.25cqw] w-[1.25cqw]" />
              <span>{t.detailSheet.actions.uploadImage}</span>
            </button>
            {draft.image_url && (
              <button
                type="button"
                onClick={() => {
                  onChangeDraft({ image_url: null });
                  setUrlInput('');
                  setEditingImage(false);
                }}
                className="cursor-pointer rounded-[0.35cqw] border border-[#8E2418]/45 px-[0.75cqw] py-[0.4cqw] font-semibold text-[#8E2418] hover:bg-[#F5D6CE]"
                style={{ fontSize: 'var(--hf-text-label)' }}
              >
                {t.detailSheet.actions.clearImage}
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingImage(false)}
              className="ml-auto cursor-pointer px-[0.5cqw] py-[0.3cqw] font-semibold text-[#6F4724]"
              style={{ fontSize: 'var(--hf-text-label)' }}
            >
              {t.actions.cancel}
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelected}
            className="hidden"
          />
        </div>
      )}

      {/* Right: Title + ID + Pills arranged via Flexbox */}
      <div className="flex min-w-0 flex-1 flex-col justify-between pt-[0.2cqw] pb-[2.25cqw]">
        {/* Top block: Title/ID (kept clear of decorative botanical leaf on far right) + Close button */}
        <div className="flex items-start justify-between gap-[1.0cqw]">
          <div className="min-w-0 flex-1 pr-[14cqw]">
            <div className="flex flex-wrap items-center gap-x-[0.55cqw] gap-y-[0.25cqw]">
              {editingName ? (
                <div className="flex min-w-0 flex-1 items-center gap-[0.4cqw]">
                  <input
                    type="text"
                    autoFocus
                    value={
                      language === 'en'
                        ? draft.name.en
                        : draft.name[language] ?? ''
                    }
                    placeholder={draft.name.en}
                    onChange={(e) => handleNameInput(language, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setEditingName(false);
                    }}
                    className="min-w-0 flex-1 rounded-[0.35cqw] border border-[#8B5D30]/60 bg-[#FFF9EC] px-[0.7cqw] py-[0.2cqw] font-bold"
                    style={{
                      fontFamily: 'var(--hf-font-display)',
                      fontSize: 'var(--hf-text-title)',
                      color: 'var(--hf-parchment-ink)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setEditingName(false);
                      setEditingImage(false);
                      setEditingEvent(false);
                      setEditingTranslations(true);
                    }}
                    title={t.detailSheet.itemSheet.header.translationsBtn}
                    aria-label={t.detailSheet.itemSheet.header.translationsBtn}
                    className="flex h-[2.3cqw] w-[2.3cqw] shrink-0 cursor-pointer items-center justify-center rounded-[0.35cqw] border border-[#966530]/45 bg-[#F6DFB6] text-[#5D3518] hover:bg-[#ECD09B]"
                  >
                    <Languages className="h-[1.25cqw] w-[1.25cqw]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    title={t.detailSheet.actions.doneEditing}
                    aria-label={t.detailSheet.actions.doneEditing}
                    className="flex h-[2.3cqw] w-[2.3cqw] shrink-0 cursor-pointer items-center justify-center rounded-[0.35cqw] bg-[#2D521E] text-[#FFF7E2]"
                  >
                    <Check className="h-[1.3cqw] w-[1.3cqw]" />
                  </button>
                </div>
              ) : (
                <>
                  <h2
                    className="max-w-full font-bold leading-[1.08] tracking-[0.01em] line-clamp-2"
                    style={{
                      fontFamily: 'var(--hf-font-display)',
                      fontSize: 'var(--hf-text-title)',
                      color: 'var(--hf-parchment-ink)',
                      overflowWrap: 'anywhere',
                    }}
                    title={displayName}
                  >
                    {displayName}
                  </h2>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingTranslations(false);
                      setEditingEvent(false);
                      setEditingImage(false);
                      setEditingName(true);
                    }}
                    title={t.detailSheet.actions.editField}
                    aria-label={t.detailSheet.actions.editField}
                    className="flex h-[2.15cqw] w-[2.15cqw] shrink-0 cursor-pointer items-center justify-center rounded-[0.35cqw] border border-[#966530]/40 bg-[#F6DFB6]/80 text-[#663B18] opacity-80 transition-opacity hover:opacity-100 hover:bg-[#ECD09B]"
                  >
                    <Pencil className="h-[1.1cqw] w-[1.1cqw]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingName(false);
                      setEditingImage(false);
                      setEditingEvent(false);
                      setEditingTranslations((v) => !v);
                    }}
                    title={t.detailSheet.itemSheet.header.translationsBtn}
                    aria-label={t.detailSheet.itemSheet.header.translationsBtn}
                    className={`flex h-[2.15cqw] w-[2.15cqw] shrink-0 cursor-pointer items-center justify-center rounded-[0.35cqw] border transition-colors ${
                      editingTranslations
                        ? 'border-[#2D521E] bg-[#2D521E] text-[#FFF7E2]'
                        : 'border-[#966530]/40 bg-[#F6DFB6]/80 text-[#663B18] opacity-80 hover:opacity-100 hover:bg-[#ECD09B]'
                    }`}
                  >
                    <Languages className="h-[1.15cqw] w-[1.15cqw]" />
                  </button>
                  {!isEventItem && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingImage(false);
                        setEditingTranslations(false);
                        setEditingName(false);
                        setEditingEvent((v) => !v);
                      }}
                      title={t.detailSheet.itemSheet.header.addEventBadge}
                      aria-label={t.detailSheet.itemSheet.header.addEventBadge}
                      className={`flex h-[2.15cqw] w-[2.15cqw] shrink-0 cursor-pointer items-center justify-center rounded-[0.35cqw] border transition-colors ${
                        editingEvent
                          ? 'border-[#2D521E] bg-[#2D521E] text-[#FFF7E2]'
                          : 'border-[#966530]/40 bg-[#F6DFB6]/80 text-[#663B18] opacity-80 hover:opacity-100 hover:bg-[#ECD09B]'
                      }`}
                    >
                      <Sparkles className="h-[1.1cqw] w-[1.1cqw]" />
                    </button>
                  )}
                </>
              )}
            </div>

            {(isEventItem || dirty || savedFlash) && (
              <div className="mt-[0.35cqw] flex flex-wrap items-center gap-x-[0.8cqw] gap-y-[0.25cqw]">
                {isEventItem && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingImage(false);
                      setEditingTranslations(false);
                      setEditingName(false);
                      setEditingEvent((v) => !v);
                    }}
                    title={
                      linkedEventLabel
                        ? `${t.detailSheet.itemSheet.header.eventBadge}: ${linkedEventLabel}`
                        : t.detailSheet.itemSheet.header.isEventItem
                    }
                    className="inline-flex h-[2.35cqw] max-w-full shrink-0 cursor-pointer items-center gap-[0.38cqw] rounded-full border border-[#F2CF6B]/85 bg-gradient-to-b from-[#2E5E24] to-[#1B3C15] px-[0.75cqw] font-bold text-[#FFF5D6] shadow-xs transition-colors hover:brightness-110"
                    style={{ fontSize: 'clamp(10px, 1.38cqw, 12px)' }}
                  >
                    {isMagicalWonderNight ? (
                      <>
                        <span aria-hidden="true" className="shrink-0 leading-none">
                          🎃
                        </span>
                        <span className="truncate">{linkedEventLabel}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-[1.1cqw] w-[1.1cqw] shrink-0" />
                        <span className="truncate">
                          {linkedEventLabel || t.detailSheet.itemSheet.header.eventBadge}
                        </span>
                      </>
                    )}
                  </button>
                )}

                {dirty && (
                  <span
                    className="font-semibold italic"
                    style={{
                      fontSize: 'var(--hf-text-meta)',
                      color: 'var(--hf-status-pending)',
                    }}
                  >
                    • {t.detailSheet.states.unsavedChanges}
                  </span>
                )}
                {!dirty && savedFlash && (
                  <span
                    className="font-bold"
                    style={{
                      fontSize: 'var(--hf-text-meta)',
                      color: 'var(--hf-status-verified)',
                    }}
                  >
                    ✓ {t.detailSheet.states.savedNotice}
                  </span>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            title={t.actions.close}
            aria-label={t.actions.close}
            className="flex h-[2.4cqw] w-[2.4cqw] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#8E5D2D]/50 bg-[#FBF0D8]/85 text-[#4A260C] shadow-xs transition-colors hover:bg-[#F3D7A0]"
          >
            <X className="h-[1.4cqw] w-[1.4cqw]" />
          </button>
        </div>

        {/* Inline Name Translations Popover (EN / PT-BR / ES) */}
        {editingTranslations && (
          <div className="absolute top-[11.2cqw] left-[24cqw] z-40 w-[43cqw] rounded-[0.55cqw] border border-[#7E4D1F] bg-[#FBF0D8] p-[1.1cqw] shadow-xl">
            <div className="mb-[0.65cqw] flex items-center justify-between gap-[0.6cqw]">
              <span
                className="font-bold"
                style={{
                  fontSize: 'var(--hf-text-label)',
                  color: 'var(--hf-parchment-ink)',
                }}
              >
                {t.detailSheet.itemSheet.header.translationsTitle}
              </span>
              <button
                type="button"
                onClick={() => setEditingTranslations(false)}
                aria-label={t.detailSheet.actions.doneEditing}
                className="flex h-[2.1cqw] w-[2.1cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] bg-[#2D521E] text-[#FFF7E2]"
              >
                <Check className="h-[1.15cqw] w-[1.15cqw]" />
              </button>
            </div>

            <div className="space-y-[0.55cqw]">
              <div>
                <label
                  className="mb-[0.15cqw] block font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.fields.nameEn}
                </label>
                <input
                  type="text"
                  value={draft.name.en}
                  onChange={(e) => handleNameInput('en', e.target.value)}
                  className="w-full rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.65cqw] py-[0.3cqw] font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink)',
                  }}
                />
              </div>

              <div>
                <label
                  className="mb-[0.15cqw] block font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.fields.namePt}
                </label>
                <input
                  type="text"
                  value={draft.name['pt-BR'] ?? ''}
                  placeholder={draft.name.en}
                  onChange={(e) => handleNameInput('pt-BR', e.target.value)}
                  className="w-full rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.65cqw] py-[0.3cqw] font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink)',
                  }}
                />
              </div>

              <div>
                <label
                  className="mb-[0.15cqw] block font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.fields.nameEs}
                </label>
                <input
                  type="text"
                  value={draft.name.es ?? ''}
                  placeholder={draft.name.en}
                  onChange={(e) => handleNameInput('es', e.target.value)}
                  className="w-full rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.65cqw] py-[0.3cqw] font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink)',
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Bottom row: Rarity (purple pill) + Product Nature (yellow pill) + Event Badge/Editor */}
        <div className="flex items-center pl-[0.9cqw]">
          <div className="flex h-[3.8cqw] w-[19.1cqw] shrink-0 items-center justify-center px-[0.7cqw]">
            <select
              aria-label="Rarity"
              value={draft.rarity || ''}
              onChange={(e) =>
                onChangeDraft({ rarity: e.target.value || null })
              }
              className="h-full w-full cursor-pointer appearance-none bg-transparent text-center font-bold tracking-[0.01em] focus:outline-none"
              style={{
                fontSize: 'var(--hf-text-pill)',
                color: 'var(--hf-pill-ink)',
                textShadow: '0 1px 2px rgba(20, 4, 18, 0.72)',
              }}
              title={getRarityLabel(draft.rarity)}
            >
              <option value="" className="bg-[#341A09] text-[#FFF6E0]">
                {t.detailSheet.states.notInformed}
              </option>
              {RARITY_OPTIONS.map((opt) => (
                <option
                  key={opt}
                  value={opt}
                  className="bg-[#341A09] text-[#FFF6E0]"
                >
                  {t.detailSheet.itemSheet.rarities[opt]}
                </option>
              ))}
              {draft.rarity === 'event' && (
                <option value="event" className="bg-[#341A09] text-[#FFF6E0]">
                  {t.detailSheet.itemSheet.rarities.event}
                </option>
              )}
            </select>
          </div>

          <div className="ml-[2.7cqw] flex h-[3.8cqw] w-[24.3cqw] shrink-0 items-center justify-center px-[0.7cqw]">
            <select
              aria-label="Product Nature"
              value={natureInfo.value}
              onChange={(e) =>
                onChangeDraft({
                  product_nature: e.target.value as ProductNature,
                })
              }
              className="h-full w-full cursor-pointer appearance-none bg-transparent text-center font-bold tracking-[0.01em] focus:outline-none"
              style={{
                fontSize: 'var(--hf-text-pill)',
                color: '#2B1504',
                textShadow: '0 1px 0 rgba(255, 244, 200, 0.55)',
              }}
            >
              {PRODUCT_NATURE_OPTIONS.map((nat) => (
                <option
                  key={nat}
                  value={nat}
                  className="bg-[#FBF0D8] text-[#2B1504]"
                >
                  {t.detailSheet.itemSheet.natures[nat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Inline Event Flag + Linked Event Popover */}
        {editingEvent && (
          <div className="absolute top-[10.8cqw] left-[24cqw] z-40 w-[34cqw] rounded-[0.55cqw] border border-[#7E4D1F] bg-[#FBF0D8] p-[1.05cqw] shadow-xl">
            <div className="mb-[0.65cqw] flex items-center justify-between gap-[0.6cqw]">
              <label className="flex cursor-pointer items-center gap-[0.5cqw]">
                <input
                  type="checkbox"
                  checked={isEventItem}
                  onChange={(e) => toggleEventFlag(e.target.checked)}
                  className="h-[1.5cqw] w-[1.5cqw] accent-[#24491D]"
                />
                <span
                  className="font-bold"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink)',
                  }}
                >
                  {t.detailSheet.itemSheet.header.isEventItem}
                </span>
              </label>

              <button
                type="button"
                onClick={() => setEditingEvent(false)}
                aria-label={t.detailSheet.actions.doneEditing}
                className="flex h-[2.1cqw] w-[2.1cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] bg-[#2D521E] text-[#FFF7E2]"
              >
                <Check className="h-[1.15cqw] w-[1.15cqw]" />
              </button>
            </div>

            {isEventItem && (
              <div>
                <label
                  className="mb-[0.2cqw] block font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-meta)',
                    color: 'var(--hf-parchment-ink-secondary)',
                  }}
                >
                  {t.detailSheet.itemSheet.header.linkedEventLabel}
                </label>
                <select
                  value={draft.event_id || ''}
                  onChange={(e) =>
                    onChangeDraft({
                      availability: 'event_limited',
                      event_id: e.target.value || null,
                    })
                  }
                  className="w-full rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.55cqw] py-[0.3cqw] font-semibold"
                  style={{
                    fontSize: 'var(--hf-text-label)',
                    color: 'var(--hf-parchment-ink)',
                  }}
                >
                  <option value="">
                    {t.detailSheet.itemSheet.header.noEventSelected}
                  </option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {getLocalizedText(ev.name, language, ev.id)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
