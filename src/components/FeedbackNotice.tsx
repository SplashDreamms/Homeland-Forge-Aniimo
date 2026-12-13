import { ExternalLink, MessageSquareWarning } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LanguageCode } from '../i18n/translations';

/**
 * URL da publicação para comentários de erros, bugs e feedback.
 * Basta substituir por sua URL completa (ex: 'https://...') quando estiver pronta.
 */
export const FEEDBACK_POST_URL = 'https://x.com/SplashDreamms/status/2132234298715701603';

const FEEDBACK_COPY: Record<
  LanguageCode,
  {
    title: string;
    subtitle: string;
    pendingHint: string;
    ariaLabel: string;
  }
> = {
  'pt-BR': {
    title: 'Achou um erro ou quer dar feedback?',
    subtitle: 'Clique aqui para comentar na publicação',
    pendingHint: 'Link da publicação será conectado em breve.',
    ariaLabel: 'Reportar erro, bug ou enviar feedback na publicação',
  },
  en: {
    title: 'Found a bug or have feedback?',
    subtitle: 'Click here to comment on the post',
    pendingHint: 'Post link will be connected soon.',
    ariaLabel: 'Report a bug or leave feedback on the post',
  },
};

interface FeedbackNoticeProps {
  language: LanguageCode;
  variant?: 'home-overlay' | 'home-mobile' | 'sidebar-desktop' | 'sidebar-mobile';
}

export function FeedbackNotice({ language, variant = 'home-overlay' }: FeedbackNoticeProps) {
  const copy = FEEDBACK_COPY[language];
  const [showPendingHint, setShowPendingHint] = useState(false);
  const hasUrl = FEEDBACK_POST_URL.trim().length > 0;

  useEffect(() => {
    if (!showPendingHint) return;
    const id = window.setTimeout(() => setShowPendingHint(false), 3200);
    return () => window.clearTimeout(id);
  }, [showPendingHint]);

  const isSidebarDesktop = variant === 'sidebar-desktop';
  const isHomeOverlay = variant === 'home-overlay';
  const isHomeMobile = variant === 'home-mobile';

  const containerClass = isSidebarDesktop
    ? 'group flex w-full cursor-pointer items-center gap-[0.42cqw] rounded-[0.62cqw] border border-[#9E7843]/55 bg-[#1B120A]/90 px-[0.58cqw] py-[0.42cqw] text-left text-[#F4E4C3] shadow-[0_3px_10px_rgba(6,4,2,0.5)] backdrop-blur-[2px] transition-all hover:border-[#D9BD83]/80 hover:bg-[#26190E]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4C27A]'
    : isHomeOverlay
      ? 'group flex max-w-[18.5cqw] cursor-pointer items-center gap-[0.48cqw] rounded-xl border border-[#9E7843]/55 bg-[#1F140C]/88 px-[0.72cqw] py-[0.45cqw] text-left text-[#F4E4C3] shadow-[0_4px_14px_rgba(10,6,3,0.5)] backdrop-blur-[2px] transition-all hover:border-[#D9BD83]/80 hover:bg-[#2A1B10]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4C27A]'
      : isHomeMobile
        ? 'group flex min-h-[42px] min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl border border-[#7D4F27]/45 bg-[#F9E3BA]/60 px-2.5 py-1.5 text-left text-[#351D0E] shadow-[inset_0_1px_0_rgba(255,244,218,0.6)] transition-colors duration-200 hover:border-[#6A3F1B]/70 hover:bg-[#FAE7C4]/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B3E19]'
        : 'group flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#9E7843]/55 bg-[#1F140C]/90 px-3.5 py-2.5 text-left text-[#F4E4C3] shadow-[0_4px_14px_rgba(10,6,3,0.45)] backdrop-blur-[2px] transition-all hover:border-[#D9BD83]/80 hover:bg-[#2A1B10]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4C27A]';

  const iconClass = isSidebarDesktop
    ? 'h-[0.88cqw] w-[0.88cqw] shrink-0 text-[#E5B85B] transition-transform duration-150 group-hover:scale-105'
    : isHomeOverlay
      ? 'h-[1.08cqw] w-[1.08cqw] shrink-0 text-[#E5B85B] transition-transform duration-150 group-hover:scale-105'
      : isHomeMobile
        ? 'h-4 w-4 shrink-0 text-[#7A4B1B] transition-transform duration-150 group-hover:scale-105'
        : 'h-4 w-4 shrink-0 text-[#E5B85B] transition-transform duration-150 group-hover:scale-105';

  const titleClass = isSidebarDesktop
    ? 'block font-serif-book text-[0.58cqw] font-bold leading-tight text-[#F6E6C4]'
    : isHomeOverlay
      ? 'block font-serif-book text-[clamp(10px,0.72cqw,12px)] font-bold leading-tight text-[#F6E6C4]'
      : isHomeMobile
        ? 'block truncate font-serif-book text-[11px] font-bold leading-tight text-[#351D0E]'
        : 'block font-serif-book text-[12.5px] font-bold leading-tight text-[#F6E6C4]';

  const subtitleClass = isSidebarDesktop
    ? 'mt-[0.08cqw] flex items-center gap-[0.22cqw] font-serif-book text-[0.52cqw] leading-tight text-[#D9BD83]'
    : isHomeOverlay
      ? 'mt-[0.12cqw] flex items-center gap-[0.28cqw] font-serif-book text-[clamp(9px,0.64cqw,10.8px)] leading-tight text-[#D9BD83]'
      : isHomeMobile
        ? 'mt-0.5 flex items-center gap-1 font-serif-book text-[10px] leading-tight text-[#693E1B]'
        : 'mt-0.5 flex items-center gap-1 font-serif-book text-[11px] leading-tight text-[#D9BD83]';

  const extIconClass = isSidebarDesktop
    ? 'h-[0.56cqw] w-[0.56cqw] shrink-0 text-[#D9BD83]/85'
    : isHomeOverlay
      ? 'h-[0.68cqw] w-[0.68cqw] shrink-0 text-[#D9BD83]/85'
      : isHomeMobile
        ? 'h-3 w-3 shrink-0 text-[#693E1B]/85'
        : 'h-3 w-3 shrink-0 text-[#D9BD83]/85';

  const content = (
    <>
      <MessageSquareWarning aria-hidden="true" className={iconClass} />
      <span className="min-w-0 flex-1">
        <span className={titleClass}>{copy.title}</span>
        <span className={subtitleClass}>
          <span className="truncate">
            {showPendingHint && !hasUrl ? copy.pendingHint : copy.subtitle}
          </span>
          <ExternalLink aria-hidden="true" className={extIconClass} />
        </span>
      </span>
    </>
  );

  if (hasUrl) {
    return (
      <a
        href={FEEDBACK_POST_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={copy.ariaLabel}
        className={containerClass}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setShowPendingHint((prev) => !prev)}
      aria-label={copy.ariaLabel}
      className={containerClass}
    >
      {content}
    </button>
  );
}
