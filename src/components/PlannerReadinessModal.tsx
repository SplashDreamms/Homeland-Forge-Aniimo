import { AnimatePresence, motion } from 'motion/react';
import { X, ShieldAlert, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useDatabase } from '../db/databaseStore';
import { REVIEW_TRANSLATIONS } from '../i18n/reviewTranslations';
import { TRANSLATIONS, type LanguageCode, type ObjectiveId } from '../i18n/translations';

interface PlannerReadinessModalProps {
  open: boolean;
  language: LanguageCode;
  motorhomeLevel: number;
  objective: ObjectiveId;
  includeEventRecipes: boolean;
  onClose: () => void;
  onOpenDatabaseReview: () => void;
  onOpenPlanner?: () => void;
}

export function PlannerReadinessModal({
  open,
  language,
  motorhomeLevel,
  objective,
  includeEventRecipes,
  onClose,
  onOpenDatabaseReview,
  onOpenPlanner,
}: PlannerReadinessModalProps) {
  const db = useDatabase();

  const homeT = TRANSLATIONS[language];
  const revT = REVIEW_TRANSLATIONS[language];

  const eligibleRecipes = db.recipes.filter(
    (r) => db.recipeEvals.get(r.id)?.recipeEligibility?.optimizerEligible,
  );
  const availableFacilities = db.facilities.filter(
    (f) => f.motorhome_unlock_level == null || f.motorhome_unlock_level <= motorhomeLevel,
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="planner-readiness-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1712]/75 p-4 backdrop-blur-xs"
        >
          <motion.div
            key="planner-readiness-dialog"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-[#D9BD83]/35 bg-[#202D24] p-6 text-[#F0EBDD] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#829477]/20 pb-3">
              <div>
                <h2 className="hf-hero-title-gold text-2xl font-black tracking-[0.04em]">
                  {revT.plannerModal.title}
                </h2>
                <p className="text-xs text-[#B7B9A7]">{revT.plannerModal.subtitle}</p>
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

        <dl className="mt-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-[#B7B9A7]">{revT.plannerModal.selectedLevel}</dt>
            <dd className="font-mono font-semibold tabular-nums text-[#F0EBDD]">
              {homeT.levelPrefix} {motorhomeLevel} ({availableFacilities.length}/{db.facilities.length} facilities)
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#B7B9A7]">{revT.plannerModal.selectedObjective}</dt>
            <dd className="font-semibold text-[#D9BD83]">{homeT.objectives[objective]}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-[#B7B9A7]">{revT.plannerModal.eventRecipes}</dt>
            <dd className="font-semibold text-[#F0EBDD]">
              {includeEventRecipes
                ? revT.plannerModal.enabled
                : revT.plannerModal.disabled}
            </dd>
          </div>
        </dl>

        <div className="mt-4 rounded-2xl border border-[#829477]/25 bg-[#18221C] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D9BD83]">
            {eligibleRecipes.length > 0 ? (
              <CheckCircle2 className="h-4 w-4 text-[#A9B99A]" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-[#C58E72]" />
            )}
            <span>{revT.plannerModal.optimizerReadiness}</span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-[#B7B9A7]">{revT.plannerModal.eligibleCountLabel}</div>
              <div className="font-mono text-xl font-bold tabular-nums text-[#A9B99A]">
                {eligibleRecipes.length}
              </div>
            </div>
            <div>
              <div className="text-[#B7B9A7]">{revT.plannerModal.pendingCountLabel}</div>
              <div className="font-mono text-xl font-bold tabular-nums text-[#D9BD83]">
                {db.recipes.length - eligibleRecipes.length}
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#B7B9A7]">
            {revT.plannerModal.safetyNotice}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <motion.button
            type="button"
            onClick={onClose}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            className="cursor-pointer rounded-xl border border-[#829477]/35 px-3.5 py-2 text-xs font-medium text-[#B7B9A7] hover:bg-[#334337] hover:text-[#F0EBDD]"
          >
            {revT.actions.close}
          </motion.button>
          <motion.button
            type="button"
            onClick={() => {
              onClose();
              onOpenDatabaseReview();
            }}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96 }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D9BD83]/45 px-3.5 py-2 text-xs font-semibold text-[#F0EBDD] hover:bg-[#334337]"
          >
            <span>{revT.plannerModal.openReview}</span>
          </motion.button>
          {onOpenPlanner && (
            <motion.button
              type="button"
              onClick={() => {
                onClose();
                onOpenPlanner();
              }}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              className="hf-btn-sheen inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#D9BD83] px-4 py-2 text-xs font-bold text-[#18221C] hover:bg-[#E4C98F]"
            >
              <span>{homeT.generateButton}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </motion.button>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
