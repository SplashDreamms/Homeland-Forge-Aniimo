import { Check, Lock } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { TRANSLATIONS, type HomeCraftItemId, type LanguageCode } from '../i18n/translations';
import { FOOD_ENERGY_ICON_URL } from '../optimizer/foodEnergyPlanner';
import {
  ANIIPOD_CRAFT_OPTIONS,
  GROWTH_FRUIT_CRAFT_OPTIONS,
  type AniipodChoiceId,
  type GrowthFruitChoiceId,
  type HomeCraftOptionDef,
  type HomeCraftPrefs,
} from '../optimizer/plannerCache';

export interface HomeFoodEnergyPreview {
  itemName: string;
  perUnit: number;
  total: number;
  units: number;
}

interface HomeCraftSelectorProps {
  language: LanguageCode;
  motorhomeLevel: number;
  value: HomeCraftPrefs;
  onChange: (next: HomeCraftPrefs) => void;
  foodEnergyEnabled?: boolean;
  onToggleFoodEnergy?: (next: boolean) => void;
  foodEnergyPreview?: HomeFoodEnergyPreview | null;
  variant?: 'overlay' | 'mobile';
}

function CraftFallbackSvg({
  itemId,
  className,
}: {
  itemId: HomeCraftItemId;
  className?: string;
}) {
  if (itemId === 'aniipod' || itemId === 'aniipod_pro' || itemId === 'aniipod_mega') {
    const shell =
      itemId === 'aniipod_mega'
        ? '#7C3AED'
        : itemId === 'aniipod_pro'
          ? '#2563EB'
          : '#3F7D4C';
    const rim = itemId === 'aniipod_mega' ? '#F3D27A' : '#EED9A7';
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
        <circle cx="12" cy="12" r="8.5" fill={shell} stroke="#3B2110" strokeWidth="1.4" />
        <path d="M4.2 12H19.8" stroke="#3B2110" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="3.1" fill={rim} stroke="#3B2110" strokeWidth="1.3" />
        <circle cx="12" cy="12" r="1.2" fill="#3B2110" />
      </svg>
    );
  }

  const berry =
    itemId === 'growth_fruit'
      ? '#D96B27'
      : itemId === 'growth_flower'
        ? '#E3A72F'
        : '#6EA832';
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 7.5C12 5.4 13.4 3.8 15.5 3.3M12 7.5C10.5 6 8.8 5.6 7.4 6.2"
        stroke="#3E6120"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="14" r="6.5" fill={berry} stroke="#3B2110" strokeWidth="1.4" />
      <circle cx="10.2" cy="12.2" r="1.4" fill="#FFF4DA" fillOpacity="0.6" />
    </svg>
  );
}

function CraftItemIcon({
  itemId,
  iconUrl,
  className,
}: {
  itemId: HomeCraftItemId;
  iconUrl: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !iconUrl) {
    return <CraftFallbackSvg itemId={itemId} className={className} />;
  }

  return (
    <img
      src={iconUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className ?? ''} object-contain drop-shadow-[0_1px_1px_rgba(32,16,4,0.22)]`}
    />
  );
}

interface CraftCategoryBlockProps<T extends HomeCraftItemId> {
  title: string;
  helperText: string;
  lockHint: string;
  selectHint: string;
  leadIconId: T;
  leadIconUrl: string;
  options: readonly HomeCraftOptionDef<T>[];
  enabled: boolean;
  selectedIds: T[];
  motorhomeLevel: number;
  language: LanguageCode;
  onToggleCategory: (nextEnabled: boolean) => void;
  onToggleItem: (id: T) => void;
  variant: 'overlay' | 'mobile';
}

function CraftCategoryBlock<T extends HomeCraftItemId>({
  title,
  helperText,
  lockHint,
  selectHint,
  leadIconId,
  leadIconUrl,
  options,
  enabled,
  selectedIds,
  motorhomeLevel,
  language,
  onToggleCategory,
  onToggleItem,
  variant,
}: CraftCategoryBlockProps<T>) {
  const t = TRANSLATIONS[language];
  const isOverlay = variant === 'overlay';
  const minCategoryLevel = Math.min(...options.map((o) => o.minHomeLevel));
  const categoryLocked = motorhomeLevel < minCategoryLevel;
  const activeChecked = !categoryLocked && enabled;

  return (
    <div
      className={`rounded-xl border transition-colors duration-200 ${
        categoryLocked
          ? 'border-[#7D4F27]/25 bg-[#F2D3A0]/35 opacity-80'
          : activeChecked
            ? 'border-[#6A3F1B]/55 bg-[#FAE7C4]/70 shadow-[inset_0_1px_0_rgba(255,248,224,0.55)]'
            : 'border-[#7D4F27]/35 bg-[#F9E3BA]/42 hover:border-[#6A3F1B]/55 hover:bg-[#FAE7C4]/65'
      } ${isOverlay ? 'p-[0.42cqw]' : 'p-3'}`}
    >
      {/* Header Switch Row */}
      <motion.button
        type="button"
        role="switch"
        aria-checked={activeChecked}
        aria-disabled={categoryLocked}
        disabled={categoryLocked}
        whileTap={categoryLocked ? undefined : { scale: 0.988 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        onClick={() => {
          if (!categoryLocked) onToggleCategory(!activeChecked);
        }}
        className={`flex w-full items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B3E19] rounded-lg ${
          isOverlay ? '' : 'min-h-[44px]'
        } ${
          categoryLocked ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span className="flex min-w-0 items-center gap-[0.42em]">
          <CraftItemIcon
            itemId={leadIconId}
            iconUrl={leadIconUrl}
            className={
              isOverlay
                ? 'h-[1.65cqw] w-[1.65cqw] shrink-0'
                : 'h-7 w-7 shrink-0'
            }
          />
          <span className="min-w-0">
            <span
              className={`block truncate font-display-book font-bold tracking-[0.03em] text-[#3B2110] ${
                isOverlay ? 'text-[clamp(11px,1.08cqw,17px)] leading-tight' : 'text-[15.5px] leading-snug'
              }`}
            >
              {title}
            </span>
            <span
              className={`block truncate font-serif-book ${
                categoryLocked ? 'text-[#6A4528]' : 'text-[#55331B]'
              } ${isOverlay ? 'text-[clamp(9.5px,0.78cqw,12px)] leading-tight' : 'text-[13px] leading-snug'}`}
            >
              {categoryLocked ? lockHint : helperText}
            </span>
          </span>
        </span>

        {categoryLocked ? (
          <span
            aria-hidden="true"
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-[#7D4F27]/35 bg-[#DFBD88]/75 font-serif-book font-bold tabular-nums text-[#5D391C] ${
              isOverlay ? 'px-[0.42cqw] py-[0.14cqw] text-[0.68cqw]' : 'px-2 py-0.5 text-[11px]'
            }`}
          >
            <Lock className={isOverlay ? 'h-[0.72cqw] w-[0.72cqw]' : 'h-3 w-3'} strokeWidth={2.1} />
            <span>{t.craftUnlockShort(minCategoryLevel)}</span>
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={`relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              activeChecked
                ? 'border-[#334B22] bg-[#3E5C29]'
                : 'border-[#7D4F27]/50 bg-[#D7B27C]/75'
            } ${isOverlay ? 'h-[1.22cqw] w-[2.18cqw] p-[0.14cqw]' : 'h-6 w-11 p-0.5'}`}
          >
            <span
              className={`block rounded-full shadow-[0_1px_2px_rgba(24,12,4,0.45)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                activeChecked ? 'bg-[#F5E5C0]' : 'bg-[#5A3519]'
              } ${
                isOverlay
                  ? `h-[0.88cqw] w-[0.88cqw] ${activeChecked ? 'translate-x-[0.94cqw]' : 'translate-x-0'}`
                  : `h-[18px] w-[18px] ${activeChecked ? 'translate-x-5' : 'translate-x-0'}`
              }`}
            />
          </span>
        )}
      </motion.button>

      {/* Expandable Item Choices ("Quais delas?") */}
      <AnimatePresence initial={false}>
        {activeChecked && (
          <motion.div
            key="craft-options"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={isOverlay ? 'mt-[0.38cqw] border-t border-[#8C5B2C]/22 pt-[0.34cqw]' : 'mt-2.5 border-t border-[#8C5B2C]/22 pt-2.5'}
          >
            <div
              className={`mb-[0.26cqw] font-serif-book font-semibold text-[#5A3519] ${
                isOverlay ? 'text-[clamp(9.5px,0.74cqw,11.5px)] leading-none' : 'mb-1.5 text-[12.5px]'
              }`}
            >
              {selectHint}
            </div>

            <div className={`grid ${isOverlay ? 'grid-cols-3 gap-[0.28cqw]' : 'grid-cols-2 gap-2 sm:grid-cols-3'}`}>
              {options.map((opt) => {
                const locked = motorhomeLevel < opt.minHomeLevel;
                const selected = !locked && selectedIds.includes(opt.id);
                const fullName = t.craftOptionNames[opt.id];
                const shortName = t.craftOptionShortNames[opt.id];
                return (
                  <motion.button
                    key={opt.id}
                    type="button"
                    disabled={locked}
                    aria-pressed={selected}
                    aria-label={
                      locked
                        ? `${fullName} (${t.craftUnlockShort(opt.minHomeLevel)})`
                        : fullName
                    }
                    title={
                      locked
                        ? `${fullName} — ${t.craftUnlockShort(opt.minHomeLevel)}`
                        : fullName
                    }
                    whileHover={locked ? undefined : { y: -1.5, scale: 1.02 }}
                    whileTap={locked ? undefined : { scale: 0.96 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    onClick={() => {
                      if (!locked) onToggleItem(opt.id);
                    }}
                    className={`relative flex flex-col items-center justify-center rounded-lg border text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#6B3E19] ${
                      locked
                        ? 'cursor-not-allowed border-[#7D4F27]/22 bg-[#E9C992]/45 opacity-65'
                        : selected
                          ? 'cursor-pointer border-[#3E5C29] bg-[#E8F0D2]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_1px_3px_rgba(42,60,18,0.2)]'
                          : 'cursor-pointer border-[#7D4F27]/35 bg-[#FDF1D6]/65 hover:border-[#6A3F1B]/65 hover:bg-[#FFF6E3]'
                    } ${isOverlay ? 'px-[0.22cqw] py-[0.28cqw]' : 'min-h-[44px] px-2 py-2.5'}`}
                  >
                    {/* Corner Selection / Lock Indicator */}
                    <span
                      aria-hidden="true"
                      className={`absolute flex items-center justify-center rounded-full transition-colors duration-150 ${
                        isOverlay ? 'top-[0.18cqw] right-[0.18cqw] h-[0.78cqw] w-[0.78cqw]' : 'top-1.5 right-1.5 h-4 w-4'
                      } ${
                        locked
                          ? 'bg-[#D7B27C]/80 text-[#5D391C]'
                          : selected
                            ? 'bg-[#3E5C29] text-[#FFF8E4]'
                            : 'border border-[#7D4F27]/45 bg-[#F9E3BA]/80 text-transparent'
                      }`}
                    >
                      {locked ? (
                        <Lock className={isOverlay ? 'h-[0.46cqw] w-[0.46cqw]' : 'h-2.5 w-2.5'} strokeWidth={2.2} />
                      ) : (
                        <motion.span
                          initial={false}
                          animate={{ scale: selected ? 1 : 0.45, opacity: selected ? 1 : 0 }}
                          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                          className="inline-flex items-center justify-center"
                        >
                          <Check className={isOverlay ? 'h-[0.5cqw] w-[0.5cqw]' : 'h-2.5 w-2.5'} strokeWidth={2.8} />
                        </motion.span>
                      )}
                    </span>

                    <CraftItemIcon
                      itemId={opt.id}
                      iconUrl={opt.iconUrl}
                      className={isOverlay ? 'h-[1.85cqw] w-[1.85cqw]' : 'h-8 w-8'}
                    />

                    <span
                      className={`mt-[0.16cqw] w-full truncate font-serif-book font-bold leading-tight ${
                        selected ? 'text-[#253A13]' : 'text-[#3F2310]'
                      } ${isOverlay ? 'text-[clamp(9px,0.72cqw,11px)]' : 'mt-1 text-[12px]'}`}
                    >
                      {shortName}
                    </span>

                    {locked && (
                      <span
                        className={`font-serif-book font-bold tabular-nums text-[#6E4523] ${
                          isOverlay ? 'text-[0.58cqw] leading-none' : 'text-[10px] leading-tight'
                        }`}
                      >
                        {t.craftUnlockShort(opt.minHomeLevel)}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function HomeCraftSelector({
  language,
  motorhomeLevel,
  value,
  onChange,
  foodEnergyEnabled = false,
  onToggleFoodEnergy,
  variant = 'overlay',
}: HomeCraftSelectorProps) {
  const t = TRANSLATIONS[language];
  const isOverlay = variant === 'overlay';

  const aniipodLockHint = `${t.aniipodsLockedNotice.levelRequirement}`;
  const growthLockHint = `${t.growthFruitsLockedNotice.levelRequirement}`;

  function handleToggleAniipods(nextEnabled: boolean) {
    if (!nextEnabled) {
      onChange({ ...value, craftAniipods: false });
      return;
    }
    const unlockedIds = ANIIPOD_CRAFT_OPTIONS.filter(
      (opt) => motorhomeLevel >= opt.minHomeLevel,
    ).map((opt) => opt.id);
    const prevUnlocked = value.aniipods.filter((id) => unlockedIds.includes(id));
    onChange({
      ...value,
      craftAniipods: unlockedIds.length > 0,
      aniipods: prevUnlocked.length > 0 ? prevUnlocked : unlockedIds,
    });
  }

  function handleToggleAniipodItem(id: AniipodChoiceId) {
    const unlockedSet = new Set(
      ANIIPOD_CRAFT_OPTIONS.filter((opt) => motorhomeLevel >= opt.minHomeLevel).map((opt) => opt.id),
    );
    const exists = value.aniipods.includes(id);
    const nextList = exists
      ? value.aniipods.filter((x) => x !== id)
      : [...value.aniipods, id];
    const unlockedSelected = nextList.filter((x) => unlockedSet.has(x));
    onChange({
      ...value,
      craftAniipods: unlockedSelected.length > 0,
      aniipods: nextList,
    });
  }

  function handleToggleGrowthFruits(nextEnabled: boolean) {
    if (!nextEnabled) {
      onChange({ ...value, craftGrowthFruits: false });
      return;
    }
    const unlockedIds = GROWTH_FRUIT_CRAFT_OPTIONS.filter(
      (opt) => motorhomeLevel >= opt.minHomeLevel,
    ).map((opt) => opt.id);
    const prevUnlocked = value.growthFruits.filter((id) => unlockedIds.includes(id));
    onChange({
      ...value,
      craftGrowthFruits: unlockedIds.length > 0,
      growthFruits: prevUnlocked.length > 0 ? prevUnlocked : unlockedIds,
    });
  }

  function handleToggleGrowthFruitItem(id: GrowthFruitChoiceId) {
    const unlockedSet = new Set(
      GROWTH_FRUIT_CRAFT_OPTIONS.filter((opt) => motorhomeLevel >= opt.minHomeLevel).map(
        (opt) => opt.id,
      ),
    );
    const exists = value.growthFruits.includes(id);
    const nextList = exists
      ? value.growthFruits.filter((x) => x !== id)
      : [...value.growthFruits, id];
    const unlockedSelected = nextList.filter((x) => unlockedSet.has(x));
    onChange({
      ...value,
      craftGrowthFruits: unlockedSelected.length > 0,
      growthFruits: nextList,
    });
  }

  return (
    <div>
      <div
        className={`font-display-book font-bold tracking-[0.04em] text-[#3B2110] ${
          isOverlay
            ? 'mb-[0.35em] text-[clamp(12px,1.38cqw,21px)]'
            : 'mb-2 text-[17px]'
        }`}
      >
        {t.extraCraftTitle}
      </div>

      <div className={`flex flex-col ${isOverlay ? 'gap-[0.55cqw]' : 'gap-3.5'}`}>
        <CraftCategoryBlock
          title={t.aniipodsTitle}
          helperText={t.aniipodsHelper}
          lockHint={`${t.aniipodsLockedNotice.prefix}${aniipodLockHint}${t.aniipodsLockedNotice.suffix}`}
          selectHint={t.craftSelectHint}
          leadIconId="aniipod"
          leadIconUrl="./assets/icons/ic_9f1730ca23e5da.webp"
          options={ANIIPOD_CRAFT_OPTIONS}
          enabled={value.craftAniipods}
          selectedIds={value.aniipods}
          motorhomeLevel={motorhomeLevel}
          language={language}
          onToggleCategory={handleToggleAniipods}
          onToggleItem={handleToggleAniipodItem}
          variant={variant}
        />

        <CraftCategoryBlock
          title={t.growthFruitsTitle}
          helperText={t.growthFruitsHelper}
          lockHint={`${t.growthFruitsLockedNotice.prefix}${growthLockHint}${t.growthFruitsLockedNotice.suffix}`}
          selectHint={t.craftSelectHint}
          leadIconId="growth_fruit"
          leadIconUrl="./assets/icons/ic_3b127c7fe48aea.webp"
          options={GROWTH_FRUIT_CRAFT_OPTIONS}
          enabled={value.craftGrowthFruits}
          selectedIds={value.growthFruits}
          motorhomeLevel={motorhomeLevel}
          language={language}
          onToggleCategory={handleToggleGrowthFruits}
          onToggleItem={handleToggleGrowthFruitItem}
          variant={variant}
        />

        {onToggleFoodEnergy && (
          <div
            className={`rounded-xl border transition-colors duration-200 ${
              foodEnergyEnabled
                ? 'border-[#6A3F1B]/55 bg-[#FAE7C4]/75 shadow-[inset_0_1px_0_rgba(255,248,224,0.55)]'
                : 'border-[#7D4F27]/35 bg-[#F9E3BA]/42 hover:border-[#6A3F1B]/55 hover:bg-[#FAE7C4]/65'
            } ${isOverlay ? 'p-[0.42cqw]' : 'p-3'}`}
          >
            <motion.button
              type="button"
              role="switch"
              aria-checked={foodEnergyEnabled}
              whileTap={{ scale: 0.988 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => onToggleFoodEnergy(!foodEnergyEnabled)}
              className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B3E19] ${
                isOverlay ? '' : 'min-h-[44px]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-[0.42em]">
                <motion.img
                  src={FOOD_ENERGY_ICON_URL}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  animate={{ scale: foodEnergyEnabled ? 1.08 : 1 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className={`shrink-0 object-contain drop-shadow-[0_1px_1px_rgba(32,16,4,0.22)] transition-opacity duration-200 ${
                    isOverlay ? 'h-[1.65cqw] w-[1.65cqw]' : 'h-7 w-7'
                  } ${foodEnergyEnabled ? 'opacity-100' : 'opacity-85'}`}
                />
                <span className="min-w-0">
                  <span
                    className={`block truncate font-display-book font-bold tracking-[0.03em] text-[#3B2110] ${
                      isOverlay ? 'text-[clamp(11px,1.08cqw,17px)] leading-tight' : 'text-[15.5px] leading-snug'
                    }`}
                  >
                    {t.foodEnergyTitle}
                  </span>
                  <span
                    className={`block truncate font-serif-book text-[#55331B] ${
                      isOverlay ? 'text-[clamp(9.5px,0.78cqw,12px)] leading-tight' : 'text-[13px] leading-snug'
                    }`}
                  >
                    {t.foodEnergyHelper}
                  </span>
                </span>
              </span>

              <span
                aria-hidden="true"
                className={`relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  foodEnergyEnabled
                    ? 'border-[#334B22] bg-[#3E5C29]'
                    : 'border-[#7D4F27]/50 bg-[#D7B27C]/75'
                } ${isOverlay ? 'h-[1.22cqw] w-[2.18cqw] p-[0.14cqw]' : 'h-6 w-11 p-0.5'}`}
              >
                <span
                  className={`block rounded-full shadow-[0_1px_2px_rgba(24,12,4,0.45)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    foodEnergyEnabled ? 'bg-[#F5E5C0]' : 'bg-[#5A3519]'
                  } ${
                    isOverlay
                      ? `h-[0.88cqw] w-[0.88cqw] ${foodEnergyEnabled ? 'translate-x-[0.94cqw]' : 'translate-x-0'}`
                      : `h-[18px] w-[18px] ${foodEnergyEnabled ? 'translate-x-5' : 'translate-x-0'}`
                  }`}
                />
              </span>
            </motion.button>
          </div>
        )}
      </div>
    </div>
  );
}
