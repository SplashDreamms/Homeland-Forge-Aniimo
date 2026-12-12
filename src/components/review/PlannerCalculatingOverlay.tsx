import { useEffect, useId, useState } from 'react';
import { motion } from 'motion/react';
import type { LanguageCode } from '../../i18n/translations';

export interface CalculatingOverlayCopy {
  title: string;
  subtitle: string;
  progressPct?: number;
  contextChips?: string[];
  milestones?: string[];
  activeMilestoneIdx?: number;
}

interface PlannerCalculatingOverlayProps {
  variant: 'fullscreen' | 'parchment-overlay' | 'forest-inline';
  language: LanguageCode;
  title?: string;
  subtitle?: string;
  progressRatio?: number | null;
  contextChips?: string[];
  milestones?: string[];
  activeMilestoneIdx?: number;
}

const DEFAULT_COPY: Record<
  LanguageCode,
  {
    overlayTitle: string;
    overlaySubtitle: string;
    launchTitle: string;
    launchSubtitle: string;
    launchMilestones: string[];
  }
> = {
  'pt-BR': {
    overlayTitle: 'Calculando Melhor Plano',
    overlaySubtitle: 'Balanceando recursos, instalações e ciclos...',
    launchTitle: 'Planejando Melhor Plano',
    launchSubtitle: 'Preparando sua rota de evolução...',
    launchMilestones: [
      'Carregando catálogo e custos',
      'Calculando evolução e recursos',
      'Finalizando livro de planejamento',
    ],
  },
  en: {
    overlayTitle: 'Calculating Optimal Plan',
    overlaySubtitle: 'Balancing resources, machines, and cycles...',
    launchTitle: 'Planning Optimal Route',
    launchSubtitle: 'Preparing your evolution plan...',
    launchMilestones: [
      'Loading catalog and costs',
      'Calculating evolution & resources',
      'Opening planning ledger',
    ],
  },
};

function MotorhomeRoadScene({
  tone,
  compact = false,
}: {
  tone: 'parchment' | 'forest';
  compact?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const isForest = tone === 'forest';
  const skyGradId = `hf-sky-${uid}`;
  const beamGradId = `hf-beam-${uid}`;
  const roadClipId = `hf-clip-${uid}`;

  const skyTop = isForest ? '#0E1C1A' : '#182C27';
  const skyMid = isForest ? '#183029' : '#284539';
  const skyBottom = isForest ? '#314738' : '#8E744C';
  const hillFar = isForest ? '#142620' : '#243C2F';
  const hillNear = isForest ? '#1E3629' : '#315035';
  const snowTint = isForest ? '#DCE7E0' : '#F4EFE1';
  const treeDark = isForest ? '#0F2418' : '#1E3C20';
  const treeLight = isForest ? '#1E4029' : '#2E592C';
  const roadFill = isForest ? '#1C2120' : '#35281D';
  const roadEdge = isForest ? '#6B7D72' : '#C9C0AA';
  const dashFill = isForest ? '#E8C87A' : '#F6DA92';
  const puffFill = isForest ? '#D3DFD8' : '#F2E9D5';

  // Painted soft falling snowflake
  const renderSnowflake = (x: number, y: number, r: number, cls: string) => (
    <g transform={`translate(${x}, ${y})`}>
      <circle cx="0" cy="0" r={r} fill="#FFFFFF" opacity="0.88" className={cls} />
    </g>
  );

  // Twinkling 4-point golden star
  const renderStar = (x: number, y: number, r: number, cls: string) => (
    <g transform={`translate(${x}, ${y})`}>
      <path
        d={`M0,${-r} Q0,0 ${r},0 Q0,0 0,${r} Q0,0 ${-r},0 Q0,0 0,${-r} Z`}
        fill="#FFEFA8"
        className={cls}
      />
    </g>
  );

  // Painted snow-dusted pine trees, festive lamp-post, and candy-cane milestone
  const winterSceneryGroup = (offsetX: number) => (
    <g transform={`translate(${offsetX}, 0)`}>
      {/* Snow-Dusted Pine 1 */}
      <g transform="translate(20, 48)">
        <rect x="7.5" y="21" width="3" height="7" fill="#422614" />
        <polygon points="9,0 1,14 17,14" fill={treeDark} />
        <polygon points="9,6 0,22 18,22" fill={treeLight} />
        <polygon points="9,0 5.4,6.4 9,5 12.6,6.4" fill={snowTint} opacity="0.9" />
      </g>

      {/* Taller Decorated Christmas Spruce */}
      <g transform="translate(76, 39)">
        <rect x="9.2" y="29" width="3.6" height="9" fill="#422614" />
        <polygon points="11,3 2,16 20,16" fill={treeLight} />
        <polygon points="11,10 1,24 21,24" fill={treeDark} />
        <polygon points="11,17 0,31 22,31" fill={treeLight} />
        <polygon points="11,3 7.2,8.8 11,7.4 14.8,8.8" fill={snowTint} opacity="0.88" />
        {/* Tiny golden star atop spruce */}
        <path
          d="M11,0 L11.8,2.2 L14,2.3 L12.2,3.6 L12.8,5.8 L11,4.5 L9.2,5.8 L9.8,3.6 L8,2.3 L10.2,2.2 Z"
          fill="#F7D26A"
        />
        {/* Subtle festive ornaments */}
        <circle cx="8.2" cy="14" r="1.2" fill="#D94032" />
        <circle cx="14" cy="19.5" r="1.2" fill="#F4CC63" />
        <circle cx="7.5" cy="25" r="1.2" fill="#F4CC63" />
        <circle cx="13.8" cy="26" r="1.2" fill="#D94032" />
      </g>

      {/* Vintage Christmas Street Lamp-Post with Warm Lantern & Wreath */}
      <g transform="translate(152, 42)">
        <rect x="7" y="11" width="2.2" height="25" rx="1" fill="#2A2622" />
        <rect x="5" y="34.5" width="6.2" height="2.4" rx="0.8" fill="#3B352F" />
        <path
          d="M8.1,12 Q8.1,6.5 14,6.5"
          fill="none"
          stroke="#2A2622"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        {/* Warm lantern glow halo */}
        <circle cx="14" cy="12" r="7.5" fill="#FFE38E" opacity="0.22" />
        {/* Lantern housing */}
        <polygon points="11.8,9 16.2,9 15.2,14.5 12.8,14.5" fill="#FFF0B0" stroke="#3B2B18" strokeWidth="0.9" />
        <rect x="11.5" y="8" width="5" height="1.4" rx="0.6" fill="#2A2622" />
        {/* Mini holiday wreath on pole */}
        <circle cx="8.1" cy="21" r="3" fill="none" stroke="#2D6A31" strokeWidth="1.8" />
        <circle cx="8.1" cy="18.2" r="1" fill="#D63228" />
        <path d="M7.4,23.6 L6.6,26.2 M8.8,23.6 L9.6,26.2" stroke="#D63228" strokeWidth="1" strokeLinecap="round" />
      </g>

      {/* Snow-Dusted Pine 3 */}
      <g transform="translate(214, 47)">
        <rect x="7" y="21" width="3" height="7" fill="#422614" />
        <polygon points="8.5,0 1,13 16,13" fill={treeDark} />
        <polygon points="8.5,6 0,22 17,22" fill={treeLight} />
        <polygon points="8.5,0 5.2,6 8.5,4.8 11.8,6" fill={snowTint} opacity="0.88" />
      </g>

      {/* Painted Candy-Cane Holiday Marker */}
      <g transform="translate(274, 57)">
        <path
          d="M4,20 L4,6 A3.4,3.4 0 0,1 10.8,6 L10.8,7.8"
          fill="none"
          stroke="#FFF8EE"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M4,20 L4,6 A3.4,3.4 0 0,1 10.8,6 L10.8,7.8"
          fill="none"
          stroke="#D6342A"
          strokeWidth="2.8"
          strokeDasharray="2.5 2.7"
          strokeLinecap="butt"
        />
      </g>

      {/* Snow-Dusted Pine 4 */}
      <g transform="translate(308, 43)">
        <rect x="8" y="25" width="3.2" height="8" fill="#422614" />
        <polygon points="9.6,2 1.5,15 17.7,15" fill={treeLight} />
        <polygon points="9.6,9 0.5,26 18.7,26" fill={treeDark} />
        <polygon points="9.6,2 6,7.8 9.6,6.5 13.2,7.8" fill={snowTint} opacity="0.88" />
      </g>
    </g>
  );

  const dashRow = (offsetX: number) => (
    <g transform={`translate(${offsetX}, 0)`}>
      {[8, 48, 88, 128, 168, 208, 248, 288, 328].map((dx) => (
        <rect
          key={dx}
          x={dx}
          y="86"
          width="22"
          height="2.8"
          rx="1.4"
          fill={dashFill}
          opacity="0.88"
        />
      ))}
    </g>
  );

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border ${
        isForest
          ? 'border-[#D9BD83]/35 bg-[#0F1B17]'
          : 'border-[#9B6B28]/60 bg-[#1B3028] shadow-[inset_0_1px_0_rgba(255,244,210,0.3)]'
      } ${compact ? 'h-[86px]' : 'h-[104px]'}`}
    >
      <svg
        viewBox="0 0 360 100"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="block h-full w-full"
      >
        <defs>
          <linearGradient id={skyGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyTop} />
            <stop offset="60%" stopColor={skyMid} />
            <stop offset="100%" stopColor={skyBottom} />
          </linearGradient>
          <linearGradient id={beamGradId} x1="0" y1="0.5" x2="1" y2="0.5">
            <stop offset="0%" stopColor="#FFE9A3" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#FFE9A3" stopOpacity="0" />
          </linearGradient>
          <clipPath id={roadClipId}>
            <rect x="0" y="0" width="360" height="100" />
          </clipPath>
        </defs>

        <g clipPath={`url(#${roadClipId})`}>
          {/* Winter Twilight Sky */}
          <rect x="0" y="0" width="360" height="78" fill={`url(#${skyGradId})`} />

          {/* Glowing Golden Moon */}
          <circle
            cx="304"
            cy="22"
            r="10.5"
            fill={isForest ? '#F6E0A8' : '#FFECB4'}
            opacity="0.94"
          />
          <circle
            cx="304"
            cy="22"
            r="18"
            fill={isForest ? '#F6E0A8' : '#FFE08A'}
            opacity="0.16"
          />

          {/* Twinkling 4-Point Christmas Stars */}
          {renderStar(42, 16, 3.6, 'hf-star-twinkle-1')}
          {renderStar(112, 12, 2.7, 'hf-star-twinkle-2')}
          {renderStar(202, 15, 3.8, 'hf-star-twinkle-3')}
          {renderStar(262, 13, 2.8, 'hf-star-twinkle-1')}
          {renderStar(338, 17, 2.9, 'hf-star-twinkle-2')}

          {/* Distant Snowy Rolling Hills (Slow Parallax) */}
          <g className="hf-road-scroll-slow">
            <path
              d="M0,74 Q45,51 90,62 T180,58 T270,63 T360,57 T450,62 T540,58 T630,63 T720,57 L720,78 L0,78 Z"
              fill={hillFar}
            />
            <path
              d="M0,76 Q60,59 120,68 T240,64 T360,69 T480,68 T600,64 T720,69 L720,78 L0,78 Z"
              fill={hillNear}
              opacity="0.92"
            />
            {/* Soft snow-dusted crest highlight */}
            <path
              d="M0,76 Q60,59 120,68 T240,64 T360,69 T480,68 T600,64 T720,69"
              fill="none"
              stroke={snowTint}
              strokeWidth="1.2"
              opacity="0.34"
            />
          </g>

          {/* Painted Christmas Forest & Street Lamp Layer (Mid Parallax) */}
          <g className="hf-road-scroll-mid">
            {winterSceneryGroup(0)}
            {winterSceneryGroup(360)}
          </g>

          {/* Road Surface with Snow-Dusted Shoulder */}
          <rect x="0" y="75.5" width="360" height="24.5" fill={roadFill} />
          <rect x="0" y="75.5" width="360" height="2.4" fill={roadEdge} opacity="0.82" />
          <rect x="0" y="97.8" width="360" height="2.2" fill="#14100B" opacity="0.48" />

          {/* Fast-Scrolling Golden Road Dashes */}
          <g className="hf-road-scroll-fast">
            {dashRow(0)}
            {dashRow(360)}
          </g>

          {/* Exhaust Puffs Behind Motorhome */}
          <g transform="translate(115, 76)">
            <circle cx="0" cy="0" r="3.2" fill={puffFill} className="hf-exhaust-puff-1" />
            <circle cx="-4" cy="-1" r="2.6" fill={puffFill} className="hf-exhaust-puff-2" />
            <circle cx="-2" cy="1" r="2.2" fill={puffFill} className="hf-exhaust-puff-3" />
          </g>

          {/* Ground Contact Shadow Under Motorhome */}
          <ellipse cx="176" cy="84" rx="46" ry="4" fill="#090D09" opacity="0.5" />

          {/* Painted Christmas Motorhome Driving Forward */}
          <g transform="translate(120, 32)">
            {/* Headlight Warm Beam */}
            <polygon points="103,33 178,19 178,49 103,40" fill={`url(#${beamGradId})`} />

            {/* Bouncing Chassis Body */}
            <g className="hf-rv-suspension">
              {/* Roof Rack Rails */}
              <rect x="15" y="9.2" width="46" height="2" rx="1" fill="#7D4F20" />
              <rect x="20" y="10" width="2" height="2.5" fill="#5B3614" />
              <rect x="54" y="10" width="2" height="2.5" fill="#5B3614" />

              {/* CHRISTMAS ELEMENT 1: Painted Christmas Tree Tied to Roof Rack */}
              <g>
                {/* Tree trunk */}
                <rect x="13.5" y="4.2" width="6.5" height="2.8" rx="0.8" fill="#5B3318" />
                {/* Layered painted pine tree lying along roof */}
                <polygon
                  points="19.5,0.2 35,5.4 19.5,9.6"
                  fill="#1E4D24"
                  stroke="#123116"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <polygon
                  points="29.5,1 46,5.4 29.5,9.3"
                  fill="#29642F"
                  stroke="#123116"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                <polygon
                  points="40.5,1.9 56.5,5.4 40.5,8.8"
                  fill="#347938"
                  stroke="#123116"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
                {/* Subtle snow dusting on roof tree */}
                <path
                  d="M23,2.2 L31,4.6 M34,2.6 L42,4.7 M44,3.1 L51,4.8"
                  stroke="#F4F7F2"
                  strokeWidth="1"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                {/* Red lashings strapping tree to rack */}
                <line x1="27" y1="2.2" x2="27" y2="10.2" stroke="#C73228" strokeWidth="1.25" />
                <line x1="43" y1="2.6" x2="43" y2="10.2" stroke="#C73228" strokeWidth="1.25" />
                {/* Painted colorful baubles */}
                <circle cx="23.5" cy="5.8" r="1.25" fill="#E04335" />
                <circle cx="35.5" cy="5.1" r="1.2" fill="#F8D264" />
                <circle cx="46.5" cy="5.7" r="1.15" fill="#E04335" />
                {/* Golden Christmas Star at tip */}
                <path
                  d="M59.5,1.8 L60.4,4.3 L63,4.4 L61,5.9 L61.6,8.4 L59.5,7 L57.4,8.4 L58,5.9 L56,4.4 L58.6,4.3 Z"
                  fill="#FAD462"
                  stroke="#7D4C0E"
                  strokeWidth="0.65"
                  strokeLinejoin="round"
                />
              </g>

              {/* Main Camper Shell (Cream Top + Forest Green Lower Trim) */}
              <path
                d="M10,13 C10,10.5 13,9.5 17,9.5 L68,9.5 C73,9.5 77,12 80,16.5 L84,22.5 L97,24.5 C101.5,25.2 104,28.2 104,33 L104,43 C104,45.5 102,47 99.5,47 L11,47 C8.5,47 7,45.2 7,42.5 L7,17.5 C7,14.8 8.2,13 10,13 Z"
                fill="#F7EBD0"
                stroke="#3C210E"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />

              {/* Roof Highlight */}
              <path
                d="M14,11.8 L67,11.8 C71,11.8 74,13.2 76.5,16.5"
                fill="none"
                stroke="#FFFBF0"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              {/* Lower Forest-Green Camper Band */}
              <path
                d="M8,33 L103,33 L103,43 C103,45 101.5,46 99.5,46 L11,46 C9,46 8,44.8 8,42.5 Z"
                fill="#29542D"
              />
              {/* Festive Crimson & Gold Trim Stripe */}
              <rect x="8" y="31.2" width="95" height="2.3" fill="#D8A338" />
              <rect x="8" y="33.5" width="95" height="1.2" fill="#9E2622" opacity="0.85" />

              {/* CHRISTMAS ELEMENT 2: Festive Garland & Fairy Light Bulbs Along Roofline */}
              <path
                d="M11,13.6 Q19,16.8 27,13.6 Q35,16.8 43,13.6 Q51,16.8 59,13.6 Q66,16.4 72,14.2"
                fill="none"
                stroke="#2E6330"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <circle cx="19" cy="15.8" r="1.15" fill="#E34234" />
              <circle cx="35" cy="15.8" r="1.15" fill="#FFD966" />
              <circle cx="51" cy="15.8" r="1.15" fill="#E34234" />
              <circle cx="65.5" cy="15.5" r="1.15" fill="#FFD966" />

              {/* Cabin Window (Warm Lit Interior Glow) */}
              <rect
                x="15"
                y="17.8"
                width="18"
                height="10.4"
                rx="2.3"
                fill="#FFE59B"
                stroke="#462811"
                strokeWidth="1.35"
              />
              <line x1="24" y1="18.2" x2="24" y2="27.8" stroke="#6E4420" strokeWidth="1" opacity="0.65" />

              {/* Side Door Window, Frame & Handle */}
              <rect
                x="39.5"
                y="17.8"
                width="13.5"
                height="10.4"
                rx="2.3"
                fill="#FFE59B"
                stroke="#462811"
                strokeWidth="1.35"
              />
              <line x1="36.5" y1="16" x2="36.5" y2="45.5" stroke="#462811" strokeWidth="1" opacity="0.45" />
              <line x1="55.5" y1="16" x2="55.5" y2="45.5" stroke="#462811" strokeWidth="1" opacity="0.45" />
              <rect x="50.5" y="36" width="3" height="1.4" rx="0.7" fill="#F2D07D" />

              {/* CHRISTMAS ELEMENT 3: Painted Christmas Wreath with Crimson Bow on Door */}
              <g transform="translate(45.5, 40.2)">
                <circle cx="0" cy="0" r="3.4" fill="none" stroke="#1E5222" strokeWidth="2.1" />
                <circle cx="0" cy="0" r="3.4" fill="none" stroke="#458C43" strokeWidth="0.9" strokeDasharray="1.8 1.8" />
                {/* Crimson bow & berries */}
                <path
                  d="M0,-3.2 C-2.4,-5.1 -3.3,-2.8 -0.6,-2.7 M0,-3.2 C2.4,-5.1 3.3,-2.8 0.6,-2.7"
                  fill="#D63228"
                  stroke="#7D1511"
                  strokeWidth="0.55"
                />
                <circle cx="0" cy="-3.1" r="0.9" fill="#E6463B" />
                <circle cx="-2.4" cy="1.8" r="0.7" fill="#E6463B" />
                <circle cx="2.5" cy="1.5" r="0.7" fill="#FAD462" />
              </g>

              {/* Cab Windshield */}
              <path
                d="M62,17.5 L75,17.5 C77.5,17.5 79.5,19 81,21.4 L85,28.2 L62,28.2 Z"
                fill="#DDF1F5"
                stroke="#462811"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path d="M66,19.4 L72,19.4 L68,26.2 L64,26.2 Z" fill="#FFFFFF" opacity="0.55" />

              {/* Rear Spare Tire & Tail Light */}
              <rect x="3.5" y="25.5" width="4.5" height="13" rx="2" fill="#2A2420" stroke="#181310" strokeWidth="1" />
              <rect x="7" y="36.2" width="2.4" height="5" rx="1" fill="#D94B38" />

              {/* Front Bumper & Glowing Headlight */}
              <rect x="99" y="33.8" width="5.5" height="4.8" rx="1.6" fill="#FFF2B3" stroke="#9C6822" strokeWidth="1" />
              <rect x="96" y="42.5" width="10.5" height="3.8" rx="1.5" fill="#B5915B" stroke="#462811" strokeWidth="1" />
              <rect x="4" y="42.5" width="6" height="3.4" rx="1.2" fill="#B5915B" stroke="#462811" strokeWidth="1" />

              {/* Wheel Arches */}
              <path d="M19,46 A10,10 0 0,1 39,46 Z" fill="#18221A" />
              <path d="M73,46 A10,10 0 0,1 93,46 Z" fill="#18221A" />
            </g>

            {/* Spinning Rear Wheel */}
            <g transform="translate(29, 46.5)">
              <g className="hf-wheel-roll">
                <circle cx="0" cy="0" r="8" fill="#231D1A" stroke="#120E0C" strokeWidth="1.4" />
                <circle cx="0" cy="0" r="4.3" fill="#E4C88B" stroke="#6E471B" strokeWidth="1.1" />
                <line x1="-3.8" y1="0" x2="3.8" y2="0" stroke="#6E471B" strokeWidth="1.1" />
                <line x1="0" y1="-3.8" x2="0" y2="3.8" stroke="#6E471B" strokeWidth="1.1" />
                <circle cx="0" cy="0" r="1.4" fill="#3C210E" />
              </g>
            </g>

            {/* Spinning Front Wheel */}
            <g transform="translate(83, 46.5)">
              <g className="hf-wheel-roll">
                <circle cx="0" cy="0" r="8" fill="#231D1A" stroke="#120E0C" strokeWidth="1.4" />
                <circle cx="0" cy="0" r="4.3" fill="#E4C88B" stroke="#6E471B" strokeWidth="1.1" />
                <line x1="-3.8" y1="0" x2="3.8" y2="0" stroke="#6E471B" strokeWidth="1.1" />
                <line x1="0" y1="-3.8" x2="0" y2="3.8" stroke="#6E471B" strokeWidth="1.1" />
                <circle cx="0" cy="0" r="1.4" fill="#3C210E" />
              </g>
            </g>
          </g>

          {/* Soft Foreground Falling Snowflakes */}
          {renderSnowflake(48, 6, 1.5, 'hf-snow-fall-1')}
          {renderSnowflake(136, 4, 1.2, 'hf-snow-fall-2')}
          {renderSnowflake(224, 7, 1.6, 'hf-snow-fall-3')}
          {renderSnowflake(292, 5, 1.3, 'hf-snow-fall-4')}
          {renderSnowflake(340, 8, 1.1, 'hf-snow-fall-2')}
        </g>
      </svg>
    </div>
  );
}

export function PlannerCalculatingOverlay({
  variant,
  language,
  title,
  subtitle,
  progressRatio,
  contextChips,
  milestones,
  activeMilestoneIdx,
}: PlannerCalculatingOverlayProps) {
  const copy = DEFAULT_COPY[language];
  const isFullscreen = variant === 'fullscreen';
  const isForest = variant === 'forest-inline';

  const [indeterminateStep, setIndeterminateStep] = useState(0);

  useEffect(() => {
    if (progressRatio !== null && progressRatio !== undefined) return;
    const id = window.setInterval(() => {
      setIndeterminateStep((prev) => (prev + 1) % 100);
    }, 55);
    return () => window.clearInterval(id);
  }, [progressRatio]);

  const resolvedTitle =
    title ?? (isFullscreen ? copy.launchTitle : copy.overlayTitle);
  const resolvedMilestones =
    milestones ?? (isFullscreen ? copy.launchMilestones : undefined);

  const activeStepText =
    resolvedMilestones && resolvedMilestones.length > 0
      ? resolvedMilestones[
          Math.max(0, Math.min(resolvedMilestones.length - 1, activeMilestoneIdx ?? 0))
        ]
      : (subtitle ?? (isFullscreen ? copy.launchSubtitle : copy.overlaySubtitle));

  const clampedRatio =
    typeof progressRatio === 'number' && Number.isFinite(progressRatio)
      ? Math.max(0.08, Math.min(1, progressRatio))
      : null;

  const barScaleX =
    clampedRatio ?? 0.28 + 0.52 * ((Math.sin((indeterminateStep / 100) * Math.PI * 2) + 1) / 2);

  const pctDisplay = clampedRatio !== null ? Math.round(clampedRatio * 100) : null;
  const metaLine =
    contextChips && contextChips.length > 0 ? contextChips.join(' · ') : null;

  if (isForest) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="flex flex-1 items-center justify-center p-6"
      >
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, scale: 0.96, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 4 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-[390px] rounded-2xl border border-[#D9BD83]/35 bg-[#121C15]/95 p-5 shadow-[0_18px_42px_rgba(0,0,0,0.52)]"
        >
          <MotorhomeRoadScene tone="forest" compact />

          <div className="mt-3.5 text-center">
            <h3 className="font-serif-book text-lg font-bold tracking-[0.03em] text-[#F5E6C4]">
              {resolvedTitle}
            </h3>
            {metaLine && (
              <p className="mt-0.5 truncate text-[11px] font-medium tracking-[0.06em] text-[#D9BD83]/80 uppercase">
                {metaLine}
              </p>
            )}
          </div>

          <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#0A100C]">
            <div
              className="hf-progress-sheen h-full w-full origin-left rounded-full bg-gradient-to-r from-[#9C7634] via-[#DFC07C] to-[#F6E4B4] transition-transform duration-150 ease-out"
              style={{ transform: `scaleX(${barScaleX})` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[#B7B9A7]">
            <span className="truncate">{activeStepText}</span>
            {pctDisplay !== null && (
              <span className="shrink-0 font-semibold text-[#D9BD83] tabular-nums">
                {pctDisplay}%
              </span>
            )}
          </div>
        </motion.div>
      </motion.div>
    );
  }

  const card = (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, y: 4 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`hf-card-parchment relative w-full rounded-2xl border border-[#A8752B]/80 text-[#351A09] shadow-[0_20px_52px_rgba(8,14,6,0.62)] ${
        isFullscreen ? 'max-w-[420px] p-5 sm:p-6' : 'max-w-[376px] p-4.5 sm:p-5'
      }`}
    >
      {/* Animated Motorhome on Scenic Road */}
      <MotorhomeRoadScene tone="parchment" compact={!isFullscreen} />

      <div className="mt-3.5 text-center">
        <h2 className="font-serif-book text-[1.2rem] leading-tight font-extrabold tracking-[0.03em] text-[#351A09] sm:text-[1.34rem]">
          {resolvedTitle}
        </h2>
        {metaLine && (
          <p className="mt-0.5 truncate text-[11px] font-semibold tracking-[0.08em] text-[#7A4C1E] uppercase">
            {metaLine}
          </p>
        )}
      </div>

      {/* Hairline gilded progress bar */}
      <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2B1B0D]/16">
        <div
          className="hf-progress-sheen h-full w-full origin-left rounded-full bg-gradient-to-r from-[#9C6822] via-[#D8A338] to-[#F3D583] transition-transform duration-150 ease-out"
          style={{ transform: `scaleX(${barScaleX})` }}
        />
      </div>

      {/* Single quiet active status line */}
      <div className="mt-2 flex items-center justify-between gap-3 font-serif-book text-xs text-[#5B3516]">
        <span className="truncate">{activeStepText}</span>
        {pctDisplay !== null && (
          <span className="shrink-0 font-bold text-[#7A4C1E] tabular-nums">
            {pctDisplay}%
          </span>
        )}
      </div>
    </motion.div>
  );

  if (isFullscreen) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C120C]/86 p-4 backdrop-blur-sm"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(217,178,104,0.13)_0%,transparent_60%)]"
        />
        {card}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="absolute inset-0 z-30 flex items-center justify-center p-4 backdrop-blur-[4px]"
    >
      {card}
    </motion.div>
  );
}
