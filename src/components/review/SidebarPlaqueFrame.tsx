import { useId } from 'react';

const PLAQUE_PATH =
  'M 14 3.5 H 116.5 L 120 6.5 L 123.5 3.5 H 226 V 9.5 H 232 V 17.5 L 237.5 24 L 232 30.5 V 38.5 H 226 V 44.5 H 123.5 L 120 41.5 L 116.5 44.5 H 14 V 38.5 H 8 V 30.5 L 2.5 24 L 8 17.5 V 9.5 H 14 Z';

const PLAQUE_INNER_PATH =
  'M 16.5 6.5 H 116 L 120 9.2 L 124 6.5 H 223.5 V 12 H 229 V 18.8 L 233.5 24 L 229 29.2 V 36 H 223.5 V 41.5 H 124 L 120 38.8 L 116 41.5 H 16.5 V 36 H 11 V 29.2 L 6.5 24 L 11 18.8 V 12 H 16.5 Z';

export function SidebarPlaqueFrame({
  active,
  tone = 'forest',
  locked = false,
}: {
  active: boolean;
  tone?: 'forest' | 'brown';
  locked?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const isBrown = tone === 'brown';
  const rimUrl = locked
    ? isBrown
      ? `url(#hfPlaqueRimBrownLocked-${uid})`
      : `url(#hfPlaqueRimLocked-${uid})`
    : isBrown
      ? active
        ? `url(#hfPlaqueRimBrownActive-${uid})`
        : `url(#hfPlaqueRimBrownIdle-${uid})`
      : active
        ? `url(#hfPlaqueRimActive-${uid})`
        : `url(#hfPlaqueRimIdle-${uid})`;
  const fillUrl = locked
    ? isBrown
      ? `url(#hfPlaqueFillBrownLocked-${uid})`
      : `url(#hfPlaqueFillLocked-${uid})`
    : isBrown
      ? active
        ? `url(#hfPlaqueFillBrownActive-${uid})`
        : `url(#hfPlaqueFillBrownIdle-${uid})`
      : active
        ? `url(#hfPlaqueFillActive-${uid})`
        : `url(#hfPlaqueFillIdle-${uid})`;
  const innerStroke = locked
    ? 'rgba(8, 12, 8, 0.82)'
    : isBrown
      ? active
        ? 'rgba(38, 22, 6, 0.78)'
        : 'rgba(24, 14, 4, 0.82)'
      : active
        ? 'rgba(20, 32, 7, 0.72)'
        : 'rgba(6, 12, 7, 0.8)';
  const fleuronFill = locked
    ? '#5C5440'
    : isBrown
      ? active
        ? '#FFE28A'
        : '#D8AD5C'
      : active
        ? '#F7D774'
        : '#7D6D41';
  const cornerTickFill = locked
    ? '#4D4736'
    : isBrown
      ? active
        ? '#F5CF6B'
        : '#C29346'
      : active
        ? '#E8BE54'
        : '#6A5B36';

  return (
    <>
      <svg
        viewBox="0 0 240 48"
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible transition-all duration-150 ${
          locked
            ? 'opacity-80 drop-shadow-[0_1px_2px_rgba(4,10,4,0.75)]'
            : active
              ? isBrown
                ? 'drop-shadow-[0_0_9px_rgba(242,193,78,0.48)]'
                : 'drop-shadow-[0_0_7px_rgba(232,190,84,0.34)]'
              : 'drop-shadow-[0_2px_3px_rgba(4,10,4,0.85)]'
        }`}
      >
        <defs>
          <linearGradient id={`hfPlaqueRimActive-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF0A8" />
            <stop offset="38%" stopColor="#E6B33E" />
            <stop offset="72%" stopColor="#C4861C" />
            <stop offset="100%" stopColor="#F5CF6B" />
          </linearGradient>
          <linearGradient id={`hfPlaqueRimIdle-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8E7945" />
            <stop offset="50%" stopColor="#5E522F" />
            <stop offset="100%" stopColor="#776335" />
          </linearGradient>
          <linearGradient id={`hfPlaqueRimLocked-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#57503C" />
            <stop offset="50%" stopColor="#3B372A" />
            <stop offset="100%" stopColor="#4A4433" />
          </linearGradient>
          <linearGradient id={`hfPlaqueFillActive-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#4D6A23" />
            <stop offset="55%" stopColor="#3B5317" />
            <stop offset="100%" stopColor="#2A3D0E" />
          </linearGradient>
          <linearGradient id={`hfPlaqueFillIdle-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1B301D" />
            <stop offset="55%" stopColor="#132315" />
            <stop offset="100%" stopColor="#0D190F" />
          </linearGradient>
          <linearGradient id={`hfPlaqueFillLocked-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#121D13" />
            <stop offset="55%" stopColor="#0C140D" />
            <stop offset="100%" stopColor="#080F09" />
          </linearGradient>

          <linearGradient id={`hfPlaqueRimBrownActive-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF0A8" />
            <stop offset="40%" stopColor="#F2C14E" />
            <stop offset="75%" stopColor="#C98A22" />
            <stop offset="100%" stopColor="#F8D878" />
          </linearGradient>
          <linearGradient id={`hfPlaqueRimBrownIdle-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#D6A954" />
            <stop offset="50%" stopColor="#9C6F2B" />
            <stop offset="100%" stopColor="#BD8E3E" />
          </linearGradient>
          <linearGradient id={`hfPlaqueRimBrownLocked-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#6D5A3B" />
            <stop offset="50%" stopColor="#4B3E28" />
            <stop offset="100%" stopColor="#5C4C32" />
          </linearGradient>
          <linearGradient id={`hfPlaqueFillBrownActive-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#5E3E12" />
            <stop offset="55%" stopColor="#452C0B" />
            <stop offset="100%" stopColor="#2E1C06" />
          </linearGradient>
          <linearGradient id={`hfPlaqueFillBrownIdle-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#4A3110" />
            <stop offset="55%" stopColor="#362209" />
            <stop offset="100%" stopColor="#241605" />
          </linearGradient>
          <linearGradient id={`hfPlaqueFillBrownLocked-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#271B0C" />
            <stop offset="55%" stopColor="#1C1308" />
            <stop offset="100%" stopColor="#130D05" />
          </linearGradient>
        </defs>

        <path
          d={PLAQUE_PATH}
          fill={fillUrl}
          stroke={rimUrl}
          strokeWidth={locked ? '1.8' : active || isBrown ? '2.8' : '2.2'}
          strokeLinejoin="miter"
          className={locked ? undefined : 'transition-all duration-150 group-hover:stroke-[#F0C860]'}
        />

        <path d={PLAQUE_INNER_PATH} fill="none" stroke={innerStroke} strokeWidth="1.2" />

        <path
          d="M 10.5 24 L 14.5 20.5 L 17 24 L 14.5 27.5 Z"
          fill={fleuronFill}
          className={locked ? undefined : 'transition-colors duration-150 group-hover:fill-[#FFE28A]'}
        />
        <path
          d="M 229.5 24 L 225.5 20.5 L 223 24 L 225.5 27.5 Z"
          fill={fleuronFill}
          className={locked ? undefined : 'transition-colors duration-150 group-hover:fill-[#FFE28A]'}
        />

        <path
          d="M 17.5 11.5 L 22 7.5 L 21 11.5 Z M 222.5 11.5 L 218 7.5 L 219 11.5 Z M 17.5 36.5 L 22 40.5 L 21 36.5 Z M 222.5 36.5 L 218 40.5 L 219 36.5 Z"
          fill={cornerTickFill}
          opacity={locked ? '0.45' : active || isBrown ? '0.95' : '0.75'}
        />
      </svg>
      {!locked && (
        <span
          aria-hidden="true"
          className="hf-plaque-sheen pointer-events-none absolute inset-[6%] overflow-hidden rounded-[5px]"
        >
          <span className="hf-plaque-sheen-bar" />
        </span>
      )}
    </>
  );
}
