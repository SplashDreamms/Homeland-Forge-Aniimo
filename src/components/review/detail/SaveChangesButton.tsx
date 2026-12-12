import type { ReviewTranslationBundle } from '../../../i18n/reviewTranslations';

interface SaveChangesButtonProps {
  dirty: boolean;
  saving: boolean;
  savedFlash: boolean;
  validationError: string | null;
  onSave: () => void;
  t: ReviewTranslationBundle;
}

export function SaveChangesButton({
  dirty,
  saving,
  savedFlash,
  validationError,
  onSave,
  t,
}: SaveChangesButtonProps) {
  return (
    <div className="relative flex h-full w-full items-center justify-center px-[8.5%]">
      {validationError && (
        <div
          role="alert"
          className="pointer-events-none absolute -top-[2.6cqw] max-w-[92%] truncate rounded bg-[#8E2418] px-[1.0cqw] py-[0.2cqw] font-semibold text-[#FFF7E2] shadow-sm"
          style={{ fontSize: 'var(--hf-text-meta)' }}
          title={validationError}
        >
          {validationError}
        </div>
      )}

      {!validationError && !saving && savedFlash && !dirty && (
        <div
          role="status"
          className="pointer-events-none absolute -top-[2.4cqw] rounded border border-[#2D521E]/60 bg-[#24491D] px-[1.0cqw] py-[0.18cqw] font-semibold text-[#FFF7E2] shadow-sm"
          style={{ fontSize: 'var(--hf-text-meta)' }}
        >
          ✓ {t.common.saved}
        </div>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={onSave}
        className={`flex h-full w-full cursor-pointer items-center justify-center rounded-[0.65cqw] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2CF6B] disabled:cursor-wait disabled:opacity-80 ${
          dirty
            ? 'hover:brightness-110 active:scale-[0.99]'
            : 'opacity-95 hover:brightness-105'
        }`}
      >
        <span
          className="font-bold tracking-[0.02em]"
          style={{
            fontFamily: 'var(--hf-font-display)',
            fontSize: 'var(--hf-text-button)',
            color: '#FFF4D4',
            textShadow: '0 1px 2px rgba(0, 0, 0, 0.78)',
          }}
        >
          {saving ? t.common.saving : t.detailSheet.actions.saveChanges}
        </span>
      </button>
    </div>
  );
}
