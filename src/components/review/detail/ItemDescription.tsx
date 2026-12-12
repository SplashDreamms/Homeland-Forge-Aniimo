import { useState } from 'react';
import { Check, Languages, Pencil } from 'lucide-react';
import type { ItemRecord, LocalizedName } from '../../../db/types';
import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';
import type { LanguageCode } from '../../../i18n/translations';
import { SectionBanner } from './SectionBanner';
import {
  buildDescriptionPatch,
  getLocalizedDescription,
  normalizeLocalizedDescription,
} from './types';

interface ItemDescriptionProps {
  draft: ItemRecord;
  language: LanguageCode;
  onChangeDraft: (patch: Partial<ItemRecord>) => void;
  t: ReviewTranslationBundle;
}

export function ItemDescription({
  draft,
  language,
  onChangeDraft,
  t,
}: ItemDescriptionProps) {
  const [editing, setEditing] = useState(false);
  const [editingTranslations, setEditingTranslations] = useState(false);

  const normalized = normalizeLocalizedDescription(draft.description);
  const displayedDesc = getLocalizedDescription(draft.description, language);
  const hasDesc = displayedDesc.trim().length > 0;
  const activeFieldVal =
    language === 'en' ? normalized.en : normalized[language] ?? '';

  function handleDescInput(lang: keyof LocalizedName, value: string) {
    onChangeDraft({
      description: buildDescriptionPatch(draft.description, lang, value),
    });
  }

  return (
    <section
      aria-label={t.detailSheet.itemSheet.banners.description}
      className="relative grid h-full min-h-0 w-full grid-rows-[3.35cqw_minmax(0,1fr)]"
    >
      <SectionBanner
        title={t.detailSheet.itemSheet.banners.description}
        maxTextWidth="15.0cqw"
      />

      <div className="flex min-h-0 items-start gap-[0.55cqw] px-[1.8cqw] py-[0.75cqw]">
        {editing ? (
          <>
            <textarea
              autoFocus
              value={activeFieldVal}
              onChange={(e) => handleDescInput(language, e.target.value)}
              placeholder={
                language !== 'en' && normalized.en
                  ? normalized.en
                  : t.detailSheet.states.notInformed
              }
              className="parchment-scroll h-full min-w-0 flex-1 resize-none rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EB] px-[0.8cqw] py-[0.4cqw] leading-snug focus:border-[#5D3518] focus:outline-none"
              style={{
                fontSize: 'var(--hf-text-body)',
                color: 'var(--hf-parchment-ink)',
                overflowWrap: 'anywhere',
              }}
            />
            <div className="mt-[0.15cqw] flex shrink-0 flex-col gap-[0.35cqw]">
              <button
                type="button"
                onClick={() => setEditing(false)}
                title={t.detailSheet.actions.doneEditing}
                aria-label={t.detailSheet.actions.doneEditing}
                className="flex h-[2.25cqw] w-[2.25cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] bg-[#2D521E] text-[#FFF7E2]"
              >
                <Check className="h-[1.25cqw] w-[1.25cqw]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setEditingTranslations(true);
                }}
                title={t.detailSheet.itemSheet.descriptionSection.translationsBtn}
                aria-label={
                  t.detailSheet.itemSheet.descriptionSection.translationsBtn
                }
                className="flex h-[2.25cqw] w-[2.25cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border border-[#966530]/45 bg-[#F6DFB6] text-[#5D3518] hover:bg-[#ECD09B]"
              >
                <Languages className="h-[1.2cqw] w-[1.2cqw]" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div
              onClick={() => {
                setEditingTranslations(false);
                setEditing(true);
              }}
              className="parchment-scroll h-full min-w-0 flex-1 cursor-text overflow-y-auto pr-[0.4cqw] leading-snug"
              style={{
                fontSize: 'var(--hf-text-body)',
                color: hasDesc
                  ? 'var(--hf-parchment-ink)'
                  : 'var(--hf-parchment-ink-muted)',
                overflowWrap: 'anywhere',
              }}
            >
              {hasDesc ? (
                <p className="whitespace-pre-wrap">{displayedDesc}</p>
              ) : (
                <p className="italic">{t.detailSheet.states.notInformed}</p>
              )}
            </div>
            <div className="mt-[0.1cqw] flex shrink-0 items-center gap-[0.35cqw]">
              <button
                type="button"
                onClick={() => {
                  setEditingTranslations(false);
                  setEditing(true);
                }}
                title={t.detailSheet.actions.editField}
                aria-label={t.detailSheet.actions.editField}
                className="flex h-[2.2cqw] w-[2.2cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border border-[#966530]/40 bg-[#F6DFB6]/80 text-[#663B18] hover:bg-[#ECD09B]"
              >
                <Pencil className="h-[1.15cqw] w-[1.15cqw]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setEditingTranslations((v) => !v);
                }}
                title={t.detailSheet.itemSheet.descriptionSection.translationsBtn}
                aria-label={
                  t.detailSheet.itemSheet.descriptionSection.translationsBtn
                }
                className={`flex h-[2.2cqw] w-[2.2cqw] cursor-pointer items-center justify-center rounded-[0.35cqw] border transition-colors ${
                  editingTranslations
                    ? 'border-[#2D521E] bg-[#2D521E] text-[#FFF7E2]'
                    : 'border-[#966530]/40 bg-[#F6DFB6]/80 text-[#663B18] hover:bg-[#ECD09B]'
                }`}
              >
                <Languages className="h-[1.15cqw] w-[1.15cqw]" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Multilingual Description Translations Popover (EN / PT-BR / ES) */}
      {editingTranslations && (
        <div className="absolute top-[3.5cqw] right-[1.8cqw] z-40 w-[52cqw] rounded-[0.55cqw] border border-[#7E4D1F] bg-[#FBF0D8] p-[1.1cqw] shadow-xl">
          <div className="mb-[0.45cqw] flex items-center justify-between gap-[0.6cqw]">
            <span
              className="font-bold"
              style={{
                fontSize: 'var(--hf-text-label)',
                color: 'var(--hf-parchment-ink)',
              }}
            >
              {t.detailSheet.itemSheet.descriptionSection.translationsTitle}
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

          <p
            className="mb-[0.6cqw] italic"
            style={{
              fontSize: 'var(--hf-text-meta)',
              color: 'var(--hf-parchment-ink-muted)',
            }}
          >
            {t.detailSheet.itemSheet.descriptionSection.englishFallbackHint}
          </p>

          <div className="space-y-[0.55cqw]">
            <div>
              <label
                className="mb-[0.15cqw] block font-semibold"
                style={{
                  fontSize: 'var(--hf-text-meta)',
                  color: 'var(--hf-parchment-ink-secondary)',
                }}
              >
                {t.detailSheet.fields.descEn}
              </label>
              <textarea
                rows={2}
                value={normalized.en}
                placeholder={t.detailSheet.states.notInformed}
                onChange={(e) => handleDescInput('en', e.target.value)}
                className="parchment-scroll w-full resize-none rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.65cqw] py-[0.3cqw] leading-snug"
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
                {t.detailSheet.fields.descPt}
              </label>
              <textarea
                rows={2}
                value={normalized['pt-BR'] ?? ''}
                placeholder={normalized.en || t.detailSheet.states.notInformed}
                onChange={(e) => handleDescInput('pt-BR', e.target.value)}
                className="parchment-scroll w-full resize-none rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.65cqw] py-[0.3cqw] leading-snug"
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
                {t.detailSheet.fields.descEs}
              </label>
              <textarea
                rows={2}
                value={normalized.es ?? ''}
                placeholder={normalized.en || t.detailSheet.states.notInformed}
                onChange={(e) => handleDescInput('es', e.target.value)}
                className="parchment-scroll w-full resize-none rounded-[0.35cqw] border border-[#8B5D30]/55 bg-[#FFF9EC] px-[0.65cqw] py-[0.3cqw] leading-snug"
                style={{
                  fontSize: 'var(--hf-text-label)',
                  color: 'var(--hf-parchment-ink)',
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
