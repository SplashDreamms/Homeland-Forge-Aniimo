interface SectionBannerProps {
  title: string;
  maxTextWidth: string;
}

export function SectionBanner({ title, maxTextWidth }: SectionBannerProps) {
  return (
    <div className="pointer-events-none flex h-[3.35cqw] w-full items-center">
      {/* Reserved icon space matching baked artwork icon bounds (5.5%..13.9%) */}
      <div
        className="h-full shrink-0"
        style={{ width: 'var(--hf-banner-icon-slot)' }}
        aria-hidden="true"
      />
      <div
        className="flex min-w-0 items-center pr-[0.4cqw]"
        style={{ maxWidth: maxTextWidth }}
      >
        <h3
          className="truncate uppercase font-bold leading-none tracking-[0.03em]"
          style={{
            fontFamily: 'var(--hf-font-display)',
            fontSize: 'var(--hf-text-banner)',
            color: 'var(--hf-banner-ink)',
            WebkitTextStroke: '0.26cqw #120903',
            paintOrder: 'stroke fill',
            textShadow: '0 1px 2px rgba(0, 0, 0, 0.9)',
          }}
          title={title}
        >
          {title}
        </h3>
      </div>
    </div>
  );
}
