import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Info, ScrollText, Sparkles, TrendingUp, X } from 'lucide-react';
import { HighlightText } from '../HighlightText';
import type { PurchasedRecipesTranslationBundle } from '../../i18n/evolutionTranslations';
import {
  PURCHASED_RECIPES,
  getPurchasedRecipeVerdict,
  type PurchasedRecipeDef,
  type PurchasedRecipeId,
  type PurchasedRecipeVerdict,
  type PurchasedRecipesMap,
} from '../../optimizer/plannerCache';

const VERDICT_SORT_RANK: Record<PurchasedRecipeVerdict, number> = {
  recommended: 0,
  situational: 1,
  skip: 2,
};

const RED_VERDICT_TERMS = [
  'não compensa em nenhum nível',
  'nunca compensa comprar',
  'não vale mais comprar esta',
  'never worth buying',
  'não compensa',
  'Dispensável',
  'Skip',
  'dura pouco',
  'short-lived',
] as const;

const AMBER_VERDICT_TERMS = [
  'Nenhuma é obrigatória',
  'None are must-buys',
  'só costuma valer a pena',
  'Situacional',
  'Situational',
  'competes for',
  'disputa',
  'só servem',
  'só serve',
  'only help',
  'Only worth it',
  'Only buy',
  'Só use',
  'Só compre',
] as const;

const GREEN_VERDICT_TERMS = [
  'Must-buy endgame pick',
  'Vale muito a pena',
  'Compra recomendada',
  'Vale a pena',
  'Worth buying',
  'Great buy',
  'Must-buy',
  'Best buy',
  'compensa o gasto',
  'compensa comprar',
  'compensa',
  'make far more profit',
  'rendem muito mais',
  'highest-profit',
  'mais lucrativas',
  'mais lucrativa',
  'dão mais lucro',
  'earn far more',
  'mais lucro',
  'ganha dela',
] as const;

const ADVICE_HIGHLIGHT_TERMS = [
  // Key structural phrases & recipes/facilities
  'receitas gratuitas',
  'receita comprada',
  'free recipes',
  'purchased recipe',
  'Notas de Fórmula',
  'Formula Notes',
  'Apenas as marcadas',
  'Only checked recipes',
  'obrigatória',
  'must-buys',
  'Guarde seus recursos',
  'save your currency',
  'beat free recipes',
  'menos plantação',
  // Facilities & key ingredients/recipes mentioned in explanations
  'Máquina de Garra',
  'Claw Game Cooker',
  'Saltibarril',
  'Bouncy Brew Keg',
  'Panela de Cozimento',
  'Simmering Pot',
  'Fogão de Brasa',
  'Blazing Stove',
  'Mesa de Criação',
  'Crafting Table',
  'Mesa Fonolfatória',
  'Phonolfactory Table',
  'Torta de Maçã',
  'Apple Tart',
  'Biscoitos de Alfazema',
  'Lavender Cookies',
  'Biscoito de Coco',
  'Coconut Cookie',
  'Garapa',
  'Sugarcane Juice',
  'Refresco de Coco',
  'Coconut Cooler',
  'Chocolate Quente de Coco',
  'Coconut Cocoa',
  'Bomba Cremosa de Morango',
  'Strawberry Cream Puff',
  'Brinquedo Trançado',
  'Woven Toy',
  'Porcelana',
  'Porcelain',
  'Flores Secas',
  'Dried Flowers',
  'Flor de Laranjeira',
  'Orange Flower',
  'Coco',
  'Coconut',
  'Grãos de Café',
  'Coffee Beans',
  'Mel de Café',
  'Coffee Honey',
  'Mel',
  'Honey',
  'Molho de Mocha',
  'Mocha Sauce',
  'Suco de Carambola com Mel',
  'Honey Starfruit Juice',
] as const;

export const PURCHASED_RECIPE_ICON_URLS: Partial<Record<PurchasedRecipeId, string>> = {
  rose_shortbread:
    './assets/icons/ic_03d1f2b55564a9.webp',
  potato_kvass:
    './assets/icons/ic_a9b5807489a85c.webp',
  ginseng_porridge:
    './assets/icons/ic_da006e6791e961.webp',
  strawberry_candy:
    './assets/icons/ic_5580702d3fc419.webp',
  flowers_in_a_bottle:
    './assets/icons/ic_b49b8755765ed9.webp',
  lotion:
    './assets/icons/ic_df348fbe8ef63d.webp',
  orange_flower_rice_drink:
    './assets/icons/ic_99befce9011ef9.webp',
  honey_coffee_bread:
    './assets/icons/ic_0af27d28e5bf16.webp',
};

interface PurchasedRecipesModalProps {
  open: boolean;
  onClose: () => void;
  value: PurchasedRecipesMap;
  onApply: (next: PurchasedRecipesMap) => void;
  t: PurchasedRecipesTranslationBundle;
  recipes?: readonly PurchasedRecipeDef[];
  getFacilityLabel?: (facility: string) => string;
  currentHomeLevel?: number;
  currentMaxHomeLevel?: number;
  theme?: 'parchment' | 'forest';
}

export function PurchasedRecipesModal({
  open,
  onClose,
  value,
  onApply,
  t,
  recipes,
  getFacilityLabel,
  currentHomeLevel,
  currentMaxHomeLevel,
  theme = 'parchment',
}: PurchasedRecipesModalProps) {
  const [draft, setDraft] = useState<PurchasedRecipesMap>(() => ({ ...value }));

  useEffect(() => {
    if (open) {
      setDraft({ ...value });
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const isForest = theme === 'forest';
  const activeRecipes = recipes ?? PURCHASED_RECIPES;
  const ownedCount = activeRecipes.filter((r) => draft[r.id] === true).length;
  const evaluationLevel =
    typeof currentHomeLevel === 'number'
      ? currentHomeLevel
      : typeof currentMaxHomeLevel === 'number'
        ? currentMaxHomeLevel
        : 7;

  const sortedRecipes = [...activeRecipes].sort((a, b) => {
    const aVerdict = getPurchasedRecipeVerdict(a.id, Math.max(evaluationLevel, a.minHomeLevel));
    const bVerdict = getPurchasedRecipeVerdict(b.id, Math.max(evaluationLevel, b.minHomeLevel));
    const rankDiff = VERDICT_SORT_RANK[aVerdict] - VERDICT_SORT_RANK[bVerdict];
    if (rankDiff !== 0) return rankDiff;
    const aUnlocked = evaluationLevel >= a.minHomeLevel ? 0 : 1;
    const bUnlocked = evaluationLevel >= b.minHomeLevel ? 0 : 1;
    if (aUnlocked !== bUnlocked) return aUnlocked - bUnlocked;
    return a.minHomeLevel - b.minHomeLevel;
  });

  const recommendedNames = sortedRecipes
    .filter((r) => getPurchasedRecipeVerdict(r.id, evaluationLevel) === 'recommended')
    .map((r) => t.recipeNames[r.id]);
  const situationalNames = sortedRecipes
    .filter((r) => getPurchasedRecipeVerdict(r.id, evaluationLevel) === 'situational')
    .map((r) => t.recipeNames[r.id]);
  const adviceTermStyles = isForest
    ? [
        { terms: RED_VERDICT_TERMS, className: 'font-extrabold text-[#EF4444]' },
        { terms: AMBER_VERDICT_TERMS, className: 'font-extrabold text-[#FCD34D]' },
        { terms: GREEN_VERDICT_TERMS, className: 'font-extrabold text-[#86EFAC]' },
      ]
    : [
        { terms: RED_VERDICT_TERMS, className: 'font-extrabold text-[#B91C1C]' },
        { terms: AMBER_VERDICT_TERMS, className: 'font-extrabold text-[#9A5B00]' },
        { terms: GREEN_VERDICT_TERMS, className: 'font-extrabold text-[#1A6326]' },
      ];

  const summaryParts =
    recommendedNames.length > 0
      ? t.adviceSummaryRecommended(recommendedNames)
      : situationalNames.length > 0
        ? t.adviceSummarySituationalOnly(situationalNames)
        : null;

  function toggleOne(id: PurchasedRecipeId) {
    setDraft((prev) => ({
      ...prev,
      [id]: prev[id] !== true,
    }));
  }

  function setAll(flag: boolean) {
    const next = { ...draft };
    for (const r of activeRecipes) {
      next[r.id] = flag;
    }
    setDraft(next);
  }

  function handleConfirm() {
    const finalized = { ...draft };
    for (const r of activeRecipes) {
      finalized[r.id] = finalized[r.id] === true;
    }
    onApply(finalized);
    onClose();
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="purchased-recipes-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#09120A]/75 p-0 backdrop-blur-[2px] md:items-center md:p-4"
          onClick={onClose}
        >
          <motion.div
            key="purchased-recipes-dialog"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`flex max-h-[90svh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl rounded-b-none border-2 shadow-2xl md:max-h-[88vh] md:rounded-3xl ${
              isForest
                ? 'border-[#D9BD83]/60 bg-[#18221C] text-[#F0EBDD]'
                : 'hf-card-parchment text-[#351A09]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`flex items-start justify-between gap-3 border-b px-4 py-3 md:px-5 md:py-3.5 ${
                isForest
                  ? 'border-[#829477]/35 bg-[#111914] text-[#F0EBDD]'
                  : 'hf-frame-forest border-[#C9963B]/75 text-[#FBF2DC]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <ScrollText
                  className={`mt-1 h-5 w-5 shrink-0 ${
                    isForest ? 'text-[#D9BD83]' : 'text-[#F1C154]'
                  }`}
                />
                <div>
                  <h3 className="hf-hero-title-gold text-xl font-black tracking-[0.04em] sm:text-2xl">
                    {t.modalTitle}
                  </h3>
                  <p
                    className={`mt-0.5 text-xs ${
                      isForest ? 'text-[#B7B9A7]' : 'font-serif-book text-[#DFD2AE]'
                    }`}
                  >
                    <HighlightText
                      text={t.modalSubtitle}
                      terms={ADVICE_HIGHLIGHT_TERMS}
                      strongClassName={
                        isForest ? 'font-bold text-[#FFE89E]' : 'font-bold text-[#FFF6DC]'
                      }
                    />
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                onClick={onClose}
                aria-label={t.closeBtn}
                whileHover={{ scale: 1.08, rotate: 90 }}
                whileTap={{ scale: 0.92 }}
                transition={{ duration: 0.16 }}
                className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl p-1.5 transition-colors md:min-h-0 md:min-w-0 ${
                  isForest
                    ? 'text-[#B7B9A7] hover:bg-[#233227] hover:text-[#F0EBDD]'
                    : 'text-[#EAD7A6] hover:bg-[#233E26]'
                }`}
              >
                <X className="h-5 w-5" />
              </motion.button>
            </div>

            <div
              className={`flex-1 space-y-2 overflow-y-auto p-3.5 ${
                isForest
                  ? 'bg-[#141D17]'
                  : 'parchment-scroll hf-table-parchment'
              }`}
            >
              {activeRecipes.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className={`flex flex-col items-center justify-center rounded-2xl border px-5 py-8 text-center ${
                    isForest
                      ? 'border-[#829477]/35 bg-[#18221C] text-[#F0EBDD]'
                      : 'border-[#B78846]/55 bg-[#FAF0D7]/85 text-[#351A09]'
                  }`}
                >
                  <ScrollText
                    className={`hf-float-gentle mb-2.5 h-8 w-8 ${
                      isForest ? 'text-[#D9BD83]' : 'text-[#8E571B]'
                    }`}
                  />
                  <h4
                    className={`text-sm font-bold ${
                      isForest ? 'text-[#F0EBDD]' : 'font-serif-book text-[#2B1406]'
                    }`}
                  >
                    {t.emptyUnlockedTitle}
                  </h4>
                  <p
                    className={`mt-1 max-w-sm text-xs leading-relaxed ${
                      isForest ? 'text-[#B7B9A7]' : 'font-serif-book text-[#6B421D]'
                    }`}
                  >
                    {t.emptyUnlockedBody}
                  </p>
                </motion.div>
              ) : (
                <>
                  <div
                    className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${
                      isForest
                        ? 'border-[#D9BD83]/45 bg-[#1B2A20] text-[#F0EBDD]'
                        : 'border-[#9B6D2E]/60 bg-[#FBF2DC] text-[#351A09] shadow-xs'
                    }`}
                  >
                    <TrendingUp
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isForest ? 'text-[#D9BD83]' : 'text-[#2E5E2A]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div
                        className={`font-bold ${
                          isForest ? 'text-[#D9BD83]' : 'font-serif-book text-[#25492A]'
                        }`}
                      >
                        {t.adviceSummaryTitle(evaluationLevel)}
                      </div>
                      <p
                        className={`mt-0.5 leading-relaxed ${
                          isForest ? 'text-[#D3D6C7]' : 'font-serif-book text-[#5B3210]'
                        }`}
                      >
                        {summaryParts ? (
                          <>
                            <HighlightText
                              text={summaryParts.before}
                              terms={ADVICE_HIGHLIGHT_TERMS}
                              termStyles={adviceTermStyles}
                              strongClassName={
                                isForest ? 'font-bold text-[#FFE28A]' : 'font-bold text-[#210D03]'
                              }
                            />
                            <strong
                              className={`font-extrabold ${
                                isForest ? 'text-[#FFE28A]' : 'text-[#210D03]'
                              }`}
                            >
                              {summaryParts.highlight}
                            </strong>
                            <HighlightText
                              text={summaryParts.after}
                              terms={ADVICE_HIGHLIGHT_TERMS}
                              termStyles={adviceTermStyles}
                              strongClassName={
                                isForest ? 'font-bold text-[#FFE28A]' : 'font-bold text-[#210D03]'
                              }
                            />
                          </>
                        ) : (
                          <HighlightText
                            text={t.adviceSummarySkipAll}
                            terms={ADVICE_HIGHLIGHT_TERMS}
                            termStyles={adviceTermStyles}
                            strongClassName={
                              isForest ? 'font-bold text-[#FFE28A]' : 'font-bold text-[#210D03]'
                            }
                          />
                        )}
                      </p>
                    </div>
                  </div>

                  {sortedRecipes.map((recipe, index) => {
                    const isOwned = draft[recipe.id] === true;
                    const iconUrl = PURCHASED_RECIPE_ICON_URLS[recipe.id];
                    const facName = getFacilityLabel ? getFacilityLabel(recipe.facility) : recipe.facility;
                    const isUnlockedForLevel =
                      typeof currentMaxHomeLevel === 'number' && currentMaxHomeLevel >= recipe.minHomeLevel;
                    const effectiveRecipeEvalLevel = Math.max(evaluationLevel, recipe.minHomeLevel);
                    const verdict = getPurchasedRecipeVerdict(recipe.id, effectiveRecipeEvalLevel);
                    const adviceBody = t.getRecipeAdvice(recipe.id, effectiveRecipeEvalLevel);
                    const unlocksLater = evaluationLevel < recipe.minHomeLevel;

                    const verdictBadgeClass =
                      verdict === 'recommended'
                        ? isForest
                          ? 'border-[#6AB259]/60 bg-[#1B3822] text-[#86EFAC]'
                          : 'border-[#1E6B29]/60 bg-[#DCF5DC] text-[#175A22]'
                        : verdict === 'situational'
                          ? isForest
                            ? 'border-[#F59E0B]/60 bg-[#32260F] text-[#FCD34D]'
                            : 'border-[#C27803]/65 bg-[#FEF0C7] text-[#8F5200]'
                          : isForest
                            ? 'border-[#DC2626] bg-[#991B1B] text-[#FFFFFF]'
                            : 'border-[#991B1B] bg-[#DC2626] text-[#FFFFFF]';

                    return (
                      <motion.button
                        key={recipe.id}
                        type="button"
                        onClick={() => toggleOne(recipe.id)}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.2,
                          delay: Math.min(index * 0.032, 0.22),
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        whileHover={{ y: -2, scale: 1.005 }}
                        whileTap={{ scale: 0.99 }}
                        className={`group flex w-full cursor-pointer items-start gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors duration-150 ${
                          isForest
                            ? isOwned
                              ? 'border-[#D9BD83]/70 bg-[#223226]'
                              : 'border-[#829477]/30 bg-[#18221C] hover:border-[#829477]/65'
                            : isOwned
                              ? 'border-[#2E5E2A] bg-[#F7EED5] shadow-xs ring-1 ring-[#3D7734]/35'
                              : 'border-[#B78846]/55 bg-[#F6E6C2]/75 hover:border-[#8E571B] hover:bg-[#F3DFB5]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            isOwned
                              ? isForest
                                ? 'border-[#D9BD83] bg-[#D9BD83] text-[#141D17]'
                                : 'border-[#1E4623] bg-[#1E4623] text-[#FBF2DC]'
                              : isForest
                                ? 'border-[#829477]/60 bg-[#111914]'
                                : 'border-[#8E571B]/60 bg-[#FAF0D7]'
                          }`}
                        >
                          <AnimatePresence mode="popLayout">
                            {isOwned && (
                              <motion.span
                                key="owned-check"
                                initial={{ scale: 0.35, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.35, opacity: 0 }}
                                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                                className="inline-flex items-center justify-center"
                              >
                                <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </span>

                        {iconUrl ? (
                          <img
                            src={iconUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="mt-0.5 h-9 w-9 shrink-0 object-contain transition-transform duration-150 group-hover:scale-110"
                          />
                        ) : (
                          <span
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 group-hover:scale-110 ${
                              isForest
                                ? 'border-[#829477]/40 bg-[#111914] text-[#D9BD83]'
                                : 'border-[#B78846]/50 bg-[#EED4A2]/70 text-[#7B4B1E]'
                            }`}
                          >
                            <Sparkles className="h-4 w-4" />
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[13px] font-bold ${
                                isForest ? 'text-[#F0EBDD]' : 'font-serif-book text-[#2B1406]'
                              }`}
                            >
                              {t.recipeNames[recipe.id]}
                            </span>
                            <span
                              className={`rounded-lg border px-1.5 py-0.5 text-[10px] font-bold leading-none ${verdictBadgeClass}`}
                            >
                              {t.verdictBadges[verdict]}
                            </span>
                            {recipe.catalogPending && (
                              <span
                                className={`rounded-lg border px-1.5 py-0.5 text-[9.5px] font-medium ${
                                  isForest
                                    ? 'border-[#829477]/40 bg-[#111914] text-[#B7B9A7]'
                                    : 'border-[#9E6E2B]/50 bg-[#EFE0BD] text-[#6B421D]'
                                }`}
                              >
                                {t.catalogPendingNote}
                              </span>
                            )}
                          </div>
                          <div
                            className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${
                              isForest ? 'text-[#B7B9A7]' : 'font-serif-book text-[#6B421D]'
                            }`}
                          >
                            {recipe.facility && recipe.facilityLevel > 0 && (
                              <>
                                <span>{t.facilityReq(facName, recipe.facilityLevel)}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span
                              className={
                                isUnlockedForLevel
                                  ? isForest
                                    ? 'font-semibold text-[#D9BD83]'
                                    : 'font-semibold text-[#3D6A1F]'
                                  : ''
                              }
                            >
                              {t.motorhomeReq(recipe.minHomeLevel)}
                            </span>
                          </div>
                          <p
                            className={`mt-1 flex items-start gap-1 text-[11px] leading-snug ${
                              isForest ? 'text-[#C8CCB9]' : 'font-serif-book text-[#522D0D]'
                            }`}
                          >
                            <Info
                              className={`mt-0.5 h-3 w-3 shrink-0 ${
                                verdict === 'recommended'
                                  ? isForest
                                    ? 'text-[#86EFAC]'
                                    : 'text-[#1E6B29]'
                                  : verdict === 'situational'
                                    ? isForest
                                      ? 'text-[#FCD34D]'
                                      : 'text-[#A86200]'
                                    : isForest
                                      ? 'text-[#EF4444]'
                                      : 'text-[#DC2626]'
                              }`}
                            />
                            <span>
                              {unlocksLater ? `${t.unlocksSoonPrefix(recipe.minHomeLevel)}: ` : ''}
                              <HighlightText
                                text={adviceBody}
                                terms={ADVICE_HIGHLIGHT_TERMS}
                                termStyles={adviceTermStyles}
                                strongClassName={
                                  isForest ? 'font-bold text-[#FFE89E]' : 'font-bold text-[#230E03]'
                                }
                              />
                            </span>
                          </p>
                        </div>

                        <motion.span
                          key={isOwned ? 'owned' : 'excluded'}
                          initial={{ scale: 0.9, opacity: 0.7 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                          className={`mt-0.5 shrink-0 rounded-xl border px-2.5 py-0.5 text-[10.5px] font-bold transition-colors ${
                            isOwned
                              ? isForest
                                ? 'border-[#6AB259]/55 bg-[#1B3321] text-[#9CE388]'
                                : 'border-[#2E5E2A]/60 bg-[#E0F0D5] text-[#1E5924]'
                              : isForest
                                ? 'border-[#829477]/35 bg-[#111914] text-[#95A092]'
                                : 'border-[#B78846]/55 bg-[#EBD4A5]/70 text-[#754519]'
                          }`}
                        >
                          {isOwned ? t.ownedBadge : t.excludedBadge}
                        </motion.span>
                      </motion.button>
                    );
                  })}
                </>
              )}
            </div>

            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 md:px-5 ${
                isForest
                  ? 'border-[#829477]/35 bg-[#111914]'
                  : 'border-[#AA7B3B]/60 bg-[#E6C485]'
              }`}
            >
              {activeRecipes.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <motion.button
                      type="button"
                      onClick={() => setAll(true)}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.96 }}
                      className={`min-h-[40px] cursor-pointer rounded-xl border px-3 py-1 text-xs font-semibold transition-colors md:min-h-0 ${
                        isForest
                          ? 'border-[#829477]/45 bg-[#18221C] text-[#F0EBDD] hover:border-[#D9BD83]'
                          : 'border-[#8E571B]/70 bg-[#FAF0D7] font-serif-book text-[#4A260B] hover:bg-[#EED4A2]'
                      }`}
                    >
                      {t.selectAllBtn}
                    </motion.button>
                    <motion.button
                      type="button"
                      onClick={() => setAll(false)}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.96 }}
                      className={`min-h-[40px] cursor-pointer rounded-xl border px-3 py-1 text-xs font-semibold transition-colors md:min-h-0 ${
                        isForest
                          ? 'border-[#829477]/45 bg-[#18221C] text-[#F0EBDD] hover:border-[#D9BD83]'
                          : 'border-[#8E571B]/70 bg-[#FAF0D7] font-serif-book text-[#4A260B] hover:bg-[#EED4A2]'
                      }`}
                    >
                      {t.selectNoneBtn}
                    </motion.button>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isForest ? 'text-[#B7B9A7]' : 'text-[#5B3210]'
                      }`}
                    >
                      {ownedCount}/{activeRecipes.length}
                    </span>
                  </div>

                  <motion.button
                    type="button"
                    onClick={handleConfirm}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    className={`hf-btn-sheen min-h-[42px] cursor-pointer rounded-xl border px-4 py-1.5 text-xs font-bold transition-colors md:min-h-0 ${
                      isForest
                        ? 'border-[#D9BD83] bg-[#D9BD83] text-[#141D17] hover:bg-[#E6CA8E]'
                        : 'border-[#3B6B1E] bg-[#1E4623] font-serif-book text-[#FBF2DC] hover:bg-[#2A5E31]'
                    }`}
                  >
                    {t.applyBtn}
                  </motion.button>
                </>
              ) : (
                <div className="flex w-full justify-end">
                  <motion.button
                    type="button"
                    onClick={onClose}
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    className={`min-h-[42px] cursor-pointer rounded-xl border px-4 py-1.5 text-xs font-bold transition-colors md:min-h-0 ${
                      isForest
                        ? 'border-[#D9BD83] bg-[#D9BD83] text-[#141D17] hover:bg-[#E6CA8E]'
                        : 'border-[#8E571B]/70 bg-[#FAF0D7] font-serif-book text-[#4A260B] hover:bg-[#EED4A2]'
                    }`}
                  >
                    {t.closeBtn}
                  </motion.button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

