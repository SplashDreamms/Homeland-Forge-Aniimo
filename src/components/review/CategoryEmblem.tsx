import {
  Armchair,
  ChefHat,
  Coins,
  Factory,
  FlaskConical,
  Hammer,
  Package,
  ScrollText,
  Sparkles,
  Sprout,
  Wheat,
} from 'lucide-react';

export function CategoryEmblem({
  category,
  imageUrl,
  kind = 'item',
  size = 'md',
  frameless = false,
}: {
  category?: string | null;
  imageUrl?: string | null;
  kind?: 'item' | 'recipe' | 'facility';
  size?: 'sm' | 'md' | 'lg';
  frameless?: boolean;
}) {
  const boxCls =
    size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-16 w-16' : 'h-9 w-9';
  const iconCls =
    size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-10 w-10' : 'h-4.5 w-4.5';

  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        className={
          frameless
            ? `${boxCls} shrink-0 object-contain`
            : `${boxCls} shrink-0 rounded border border-[#8E5D2D]/45 object-cover shadow-xs`
        }
      />
    );
  }

  let Icon = Package;
  let colorClass = 'text-[#73421C]';

  if (kind === 'recipe') {
    Icon = ChefHat;
    colorClass = 'text-[#5A3214]';
  } else if (kind === 'facility') {
    Icon = Factory;
    colorClass = 'text-[#3F5320]';
  } else {
    switch (category) {
      case 'crop_mutation':
      case 'season_crop_seed':
        Icon = Sprout;
        colorClass = 'text-[#3C601D]';
        break;
      case 'season_recipe_output':
      case 'consumable':
        Icon = FlaskConical;
        colorClass = 'text-[#8B3D1A]';
        break;
      case 'formula_note':
      case 'furniture_blueprint':
        Icon = ScrollText;
        colorClass = 'text-[#6A4519]';
        break;
      case 'furniture':
        Icon = Armchair;
        colorClass = 'text-[#5C3A1B]';
        break;
      case 'currency_or_reward':
        Icon = Coins;
        colorClass = 'text-[#8C6414]';
        break;
      case 'profile_cosmetic':
        Icon = Sparkles;
        colorClass = 'text-[#6D3F6B]';
        break;
      case 'raw_resource':
      case 'ingredient_or_raw_resource':
        Icon = Wheat;
        colorClass = 'text-[#6D4B1D]';
        break;
      case 'crafted_good':
        Icon = Hammer;
        colorClass = 'text-[#5A3519]';
        break;
      default:
        Icon = Package;
        colorClass = 'text-[#6A4320]';
    }
  }

  return (
    <div
      className={
        frameless
          ? `flex ${boxCls} shrink-0 items-center justify-center`
          : `flex ${boxCls} shrink-0 items-center justify-center rounded-full border border-[#A5763D]/45 bg-[#F8E7C4]/75 shadow-[inset_0_1px_2px_rgba(255,255,255,0.65)]`
      }
    >
      <Icon className={`${iconCls} ${colorClass}`} strokeWidth={1.85} />
    </div>
  );
}
