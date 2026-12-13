import { useId } from 'react';

export function StarLevelIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="hfStarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFE97D" />
          <stop offset="55%" stopColor="#E6AD2E" />
          <stop offset="100%" stopColor="#B87612" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.4 L14.95 8.38 L21.55 9.34 L16.78 13.99 L17.9 20.56 L12 17.46 L6.1 20.56 L7.22 13.99 L2.45 9.34 L9.05 8.38 Z"
        fill="url(#hfStarGrad)"
        stroke="#6E4209"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M12 4.3 L13.8 8.3 L10.2 8.3 Z"
        fill="#FFF6BD"
        fillOpacity="0.65"
      />
    </svg>
  );
}

export function AbilityElementIcon({
  ability,
  className,
  tone = 'dark-green',
}: {
  ability: string;
  className?: string;
  tone?: 'dark-green' | 'light';
}) {
  const spriteToneClass = tone === 'dark-green' ? 'aniimo-icon-dark-green' : '';

  switch (ability) {
    case 'Ice':
      return (
        <img
          src="./assets/icons/ic_7def2724d67456.webp"
          alt="Gelo"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Light':
      return (
        <img
          src="./assets/icons/ic_ce492a3783bfc0.webp"
          alt="Luz"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Fire':
      return (
        <img
          src="./assets/icons/ic_94e134d7081d08.webp"
          alt="Fogo"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Dark':
      return (
        <img
          src="./assets/icons/ic_2fadea8ca664e1.webp"
          alt="Sombra"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Lightning':
      return (
        <img
          src="./assets/icons/ic_268beb2c7c16e3.webp"
          alt="Raio"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Wind':
      return (
        <img
          src="./assets/icons/ic_1e0c62d9249902.webp"
          alt="Vento"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Earth':
      return (
        <img
          src="./assets/icons/ic_c8e17aca728ef5.webp"
          alt="Terra"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Water':
      return (
        <img
          src="./assets/icons/ic_f1624d510abc08.webp"
          alt="Água"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Grass':
      return (
        <img
          src="./assets/icons/ic_0a6d8017bde14a.webp"
          alt="Planta"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Perfumery':
      return (
        <img
          src="./assets/icons/ic_941115d54ab8de.webp"
          alt="Perfumaria"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Leisure':
      return (
        <img
          src="./assets/icons/ic_af6fe738224c5c.webp"
          alt="Lazer"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
    case 'Artisanship':
    default:
      return (
        <img
          src="./assets/icons/ic_d3eeec9ad2ca67.webp"
          alt="Artesanato"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} ${spriteToneClass} object-contain`}
        />
      );
  }
}

export function AniimoFamilyPortrait({
  iconUrl,
  alt,
  title,
  size = 'sm',
  selected = false,
  className = '',
  imgClassName,
}: {
  iconUrl: string;
  alt: string;
  title?: string;
  size?: 'xs' | 'sm' | 'md';
  selected?: boolean;
  className?: string;
  imgClassName?: string;
}) {
  const sizeClass =
    size === 'xs'
      ? 'h-5.5 w-5.5'
      : size === 'md'
        ? 'h-9 w-9'
        : 'h-8 w-8';

  const frameClass = selected
    ? 'border-[#F1C154] bg-[radial-gradient(circle_at_35%_25%,#FFF9E2_0%,#E9C776_72%,#A67226_100%)] ring-1 ring-inset ring-[#FFFDF0]/75 shadow-[0_0_9px_rgba(241,193,84,0.45)]'
    : 'border-[#9B661E]/90 bg-[radial-gradient(circle_at_35%_25%,#FFFDF4_0%,#F6E3B6_74%,#DCAC5B_100%)] ring-1 ring-inset ring-[#FFFDF2]/80 shadow-[0_1.5px_4px_rgba(40,20,5,0.34)]';

  const resolvedImgOffset =
    imgClassName ?? (iconUrl.includes('an_7066e671bdb5e5') ? 'translate-y-[12%]' : '');

  return (
    <span
      title={title ?? alt}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-[1.5px] transition-transform duration-150 ${sizeClass} ${frameClass} ${className}`}
    >
      <img
        src={iconUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="eager"
        decoding="sync"
        draggable={false}
        className={`h-full w-full scale-[1.38] rounded-full object-cover object-center ${resolvedImgOffset}`}
      />
    </span>
  );
}

const PERSONALITY_BADGE_STYLES: Record<
  string,
  { bg: string; border: string; text: string }
> = {
  J: { bg: '#2C7235', border: '#1B4B21', text: '#FFF7DF' },
  I: { bg: '#2C658C', border: '#173C56', text: '#FFF7DF' },
  E: { bg: '#C6661D', border: '#75370A', text: '#FFF7DF' },
  N: { bg: '#3E7E5B', border: '#1D4A31', text: '#FFF7DF' },
  S: { bg: '#9F6A20', border: '#5A3A0D', text: '#FFF7DF' },
  F: { bg: '#325E8A', border: '#1B3857', text: '#FFF7DF' },
  T: { bg: '#7E4182', border: '#4A214D', text: '#FFF7DF' },
  P: { bg: '#B44D32', border: '#6A2514', text: '#FFF7DF' },
};

export function PersonalityBadgeTile({
  letter,
  applied,
  className = '',
}: {
  letter: string | null;
  applied: boolean;
  className?: string;
}) {
  if (!letter) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded border border-dashed border-[#8E6F46]/65 bg-[#E7D4AF]/75 font-serif-book font-bold text-[#6E5333] ${className}`}
      >
        —
      </span>
    );
  }
  const palette = PERSONALITY_BADGE_STYLES[letter] ?? PERSONALITY_BADGE_STYLES.J;
  return (
    <span
      className={`inline-flex items-center justify-center rounded font-serif-book font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_1px_2px_rgba(0,0,0,0.25)] ${className}`}
      style={{
        backgroundColor: applied ? palette.bg : '#7E715D',
        border: `1.5px solid ${applied ? palette.border : '#4F4639'}`,
        color: palette.text,
        opacity: applied ? 1 : 0.72,
      }}
    >
      {letter}
    </span>
  );
}

export function SummaryCardIcon({
  kind,
  className,
}: {
  kind: 'machines' | 'products' | 'timer' | 'coins' | 'efficiency';
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  switch (kind) {
    case 'machines':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`gear-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F5CE6D" />
              <stop offset="100%" stopColor="#B8761A" />
            </linearGradient>
          </defs>
          <path
            d="M21 6 H27 L28.2 10.6 C29.6 11 30.9 11.5 32.1 12.2 L36.1 9.8 L40.3 14 L37.9 18 C38.6 19.2 39.1 20.5 39.5 21.9 L44 23 V29 L39.5 30.1 C39.1 31.5 38.6 32.8 37.9 34 L40.3 38 L36.1 42.2 L32.1 39.8 C30.9 40.5 29.6 41 28.2 41.4 L27 46 H21 L19.8 41.4 C18.4 41 17.1 40.5 15.9 39.8 L11.9 42.2 L7.7 38 L10.1 34 C9.4 32.8 8.9 31.5 8.5 30.1 L4 29 V23 L8.5 21.9 C8.9 20.5 9.4 19.2 10.1 18 L7.7 14 L11.9 9.8 L15.9 12.2 C17.1 11.5 18.4 11 19.8 10.6 Z"
            fill={`url(#gear-${uid})`}
            stroke="#59320B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="26" r="8.5" fill="#FBF0D1" stroke="#59320B" strokeWidth="1.8" />
          <circle cx="24" cy="26" r="4" fill="#9E621B" />
        </svg>
      );
    case 'products':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <polygon
            points="24,6 41,14.5 24,23 7,14.5"
            fill="#F3CA7A"
            stroke="#5D3410"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <polygon
            points="7,14.5 24,23 24,42 7,33.5"
            fill="#CF9446"
            stroke="#5D3410"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <polygon
            points="41,14.5 24,23 24,42 41,33.5"
            fill="#A86D2A"
            stroke="#5D3410"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M15.5 10.2 L32.5 18.8" stroke="#7E4817" strokeWidth="1.8" />
        </svg>
      );
    case 'timer':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="19" y="5" width="10" height="4" rx="1.5" fill="#B8761E" stroke="#4D2B0B" strokeWidth="1.5" />
          <line x1="24" y1="9" x2="24" y2="12" stroke="#4D2B0B" strokeWidth="2.5" />
          <circle cx="24" cy="27" r="15.5" fill="#DCA046" stroke="#532E0B" strokeWidth="2" />
          <circle cx="24" cy="27" r="12" fill="#FFF4D6" stroke="#85521A" strokeWidth="1.4" />
          <path d="M24 18 V27 L30.5 31" fill="none" stroke="#472609" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="27" r="2.1" fill="#7D4311" />
        </svg>
      );
    case 'coins':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          {/* Left stack */}
          <ellipse cx="17" cy="36" rx="9" ry="3.8" fill="#B37412" stroke="#553107" strokeWidth="1.5" />
          <ellipse cx="17" cy="31" rx="9" ry="3.8" fill="#D1901F" stroke="#553107" strokeWidth="1.5" />
          <ellipse cx="17" cy="26" rx="9" ry="3.8" fill="#E8AE31" stroke="#553107" strokeWidth="1.5" />
          <ellipse cx="17" cy="21" rx="9" ry="3.8" fill="#F9CD55" stroke="#553107" strokeWidth="1.5" />
          {/* Right stack */}
          <ellipse cx="31" cy="38" rx="9" ry="3.8" fill="#B37412" stroke="#553107" strokeWidth="1.5" />
          <ellipse cx="31" cy="33" rx="9" ry="3.8" fill="#D69624" stroke="#553107" strokeWidth="1.5" />
          <ellipse cx="31" cy="28" rx="9" ry="3.8" fill="#F7C950" stroke="#553107" strokeWidth="1.5" />
          <path d="M31 26 V30 M29 28 H33" stroke="#85500A" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'efficiency':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="8" y="28" width="7" height="12" rx="1.5" fill="#D58D2A" stroke="#522F0A" strokeWidth="1.6" />
          <rect x="19" y="21" width="7" height="19" rx="1.5" fill="#E4A93B" stroke="#522F0A" strokeWidth="1.6" />
          <rect x="30" y="13" width="7" height="27" rx="1.5" fill="#63A332" stroke="#264C0E" strokeWidth="1.6" />
          <path
            d="M8 21 L18 14 L25 16 L36 7"
            fill="none"
            stroke="#4B280A"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polygon points="38,5 32,6 37,11" fill="#4B280A" />
        </svg>
      );
  }
}

export function MachineIllustrationIcon({
  facility,
  className,
}: {
  facility: string;
  className?: string;
}) {
  switch (facility) {
    case 'Jukebox Dryer':
      return (
        <img
          src="./assets/icons/ic_9ad2436d43db68.webp"
          alt="Secadora Jukebox"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Blazing Stove':
      return (
        <img
          src="./assets/icons/ic_e5c05caf4e3f28.webp"
          alt="Fogão de Brasa"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Mine':
      return (
        <img
          src="./assets/icons/ic_41e05fe71b2b59.webp"
          alt="Mina"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Crafting Table':
      return (
        <img
          src="./assets/icons/ic_0b86aad93a192e.webp"
          alt="Mesa de Criação"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Tidewhisper Sandcastle':
      return (
        <img
          src="./assets/icons/ic_3b7dae86c51ec9.webp"
          alt="Castelo de Areia"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Dewy House':
      return (
        <img
          src="./assets/icons/ic_371455a845d606.webp"
          alt="Casa Orvalhada"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Carousel Mill':
      return (
        <img
          src="./assets/icons/ic_9f625c2ba321fe.webp"
          alt="Moinho de Carrol"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Floral Windmill':
      return (
        <img
          src="./assets/icons/ic_4387637a32419a.webp"
          alt="Moinho de Vento Floral"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Joy Wheel Loom':
      return (
        <img
          src="./assets/icons/ic_b2adfda03fc7ae.webp"
          alt="Tear Roda-Gigante"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Claw Game Cooker':
      return (
        <img
          src="./assets/icons/ic_d0772d7129fde4.webp"
          alt="Máquina de Garra Gurmê"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Simmering Pot':
      return (
        <img
          src="./assets/icons/ic_49c62ab15adc03.webp"
          alt="Panela de Cozimento"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Phonolfactory Table':
      return (
        <img
          src="./assets/icons/ic_746cf718b5b520.webp"
          alt="Mesa Fonolfatória"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Bouncy Brew Keg':
      return (
        <img
          src="./assets/icons/ic_41aba9b9caa004.webp"
          alt="Saltibarril"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Pickling Jar':
      return (
        <img
          src="./assets/icons/ic_d20700bedb2733.webp"
          alt="Pote de Conserva"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Well':
      return (
        <img
          src="./assets/icons/ic_33db35a68b91b0.webp"
          alt="Poço"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Nimbus Bed':
      return (
        <img
          src="./assets/icons/ic_750633811fa793.webp"
          alt="Cama Nimbo"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Starfall Hammock':
      return (
        <img
          src="./assets/icons/ic_2b9869bfe5d972.webp"
          alt="Rede Quedestrela"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Woodworking Bench':
      return (
        <img
          src="./assets/icons/ic_50ce067de2404a.webp"
          alt="Banca de Marcenaria"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Chimney Kiln':
      return (
        <img
          src="./assets/icons/ic_b1feb0fbf8b61d.webp"
          alt="Forno com Chaminé"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Dance Pad Polisher':
      return (
        <img
          src="./assets/icons/ic_3b127c7fe48aea.webp"
          alt="Jogo de Dança Lapidador"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Aniipod Maker':
      return (
        <img
          src="./assets/icons/ic_9f1730ca23e5da.webp"
          alt="Fábrica de Aniicápsulas"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Farmland':
      return (
        <img
          src="./assets/icons/ic_73dfb47395ed09.webp"
          alt="Fazenda"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Woodland':
      return (
        <img
          src="./assets/icons/ic_90bb8bc15ad0bf.webp"
          alt="Bosque"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Heat Furnace':
      return (
        <img
          src="./assets/icons/ic_5a8bbcdfd0685e.webp"
          alt="Forno de Calor"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Cooling Unit':
      return (
        <img
          src="./assets/icons/ic_16df7320224773.webp"
          alt="Resfriador"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Sunlamp':
      return (
        <img
          src="./assets/icons/ic_03f960c205c4b2.webp"
          alt="Lâmpada Solar"
          referrerPolicy="no-referrer"
          className={`${className ?? ''} object-contain`}
        />
      );
    case 'Storage Unit':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="7" y="13" width="34" height="27" rx="4" fill="#9D622A" stroke="#472709" strokeWidth="2" />
          <path d="M7 22 H41" stroke="#472709" strokeWidth="2" />
          <rect x="13" y="13" width="4" height="27" fill="#D59E42" stroke="#5A360B" strokeWidth="1" />
          <rect x="31" y="13" width="4" height="27" fill="#D59E42" stroke="#5A360B" strokeWidth="1" />
          <rect x="20" y="19" width="8" height="7" rx="1.5" fill="#F7D56F" stroke="#5A360B" strokeWidth="1.4" />
          <circle cx="24" cy="22.5" r="1.2" fill="#472709" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="10" y="14" width="28" height="24" rx="4" fill="#C48946" stroke="#4F2D0E" strokeWidth="2" />
          <circle cx="24" cy="26" r="6" fill="#F4CF6C" stroke="#4F2D0E" strokeWidth="1.6" />
        </svg>
      );
  }
}
