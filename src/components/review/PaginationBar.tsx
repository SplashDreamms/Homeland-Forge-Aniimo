import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { LanguageCode } from '../../i18n/translations';

interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  language: LanguageCode;
  entityNoun?: string;
}

export function PaginationBar({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  language,
  entityNoun = 'items',
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  const showingLabel =
    language === 'pt-BR'
      ? `Mostrando ${startIdx} – ${endIdx} de ${totalItems} ${entityNoun}`
      : `Showing ${startIdx} – ${endIdx} of ${totalItems} ${entityNoun}`;

  const perPageLabel = language === 'pt-BR' ? 'Por página:' : 'Per page:';

  // Build smart page numbers with ellipsis
  const pages: Array<number | '...'> = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (safePage > 3) pages.push('...');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (safePage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D9BD83]/20 pt-2 text-[11px] text-[#E6DEC8]">
      <div className="tabular-nums text-[#D9BD83]/90">{showingLabel}</div>

      <nav className="flex items-center gap-1" aria-label="Pagination">
        <motion.button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={safePage <= 1}
          aria-label="First page"
          whileHover={safePage <= 1 ? undefined : { y: -0.5 }}
          whileTap={safePage <= 1 ? undefined : { scale: 0.92 }}
          transition={{ duration: 0.13 }}
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-[#D9BD83]/35 bg-[#121F15]/80 text-[#E6DEC8] transition-colors hover:border-[#D9BD83] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronsLeft className="h-3 w-3" />
        </motion.button>
        <motion.button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          whileHover={safePage <= 1 ? undefined : { y: -0.5 }}
          whileTap={safePage <= 1 ? undefined : { scale: 0.92 }}
          transition={{ duration: 0.13 }}
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-[#D9BD83]/35 bg-[#121F15]/80 text-[#E6DEC8] transition-colors hover:border-[#D9BD83] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronLeft className="h-3 w-3" />
        </motion.button>

        {pages.map((p, idx) =>
          p === '...' ? (
            <span key={`e_${idx}`} className="px-1 text-[#B7B9A7]">
              …
            </span>
          ) : (
            <motion.button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-current={p === safePage ? 'page' : undefined}
              whileHover={p === safePage ? undefined : { y: -0.5 }}
              whileTap={{ scale: 0.92 }}
              transition={{ duration: 0.13 }}
              className={`inline-flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-lg px-1.5 font-mono text-[11px] tabular-nums transition-colors ${
                p === safePage
                  ? 'border border-[#F0D99C] bg-[#D9BD83] font-bold text-[#1A1308] shadow-xs'
                  : 'border border-transparent text-[#E6DEC8] hover:border-[#D9BD83]/35 hover:bg-[#1A291D]'
              }`}
            >
              {p}
            </motion.button>
          ),
        )}

        <motion.button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          whileHover={safePage >= totalPages ? undefined : { y: -0.5 }}
          whileTap={safePage >= totalPages ? undefined : { scale: 0.92 }}
          transition={{ duration: 0.13 }}
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-[#D9BD83]/35 bg-[#121F15]/80 text-[#E6DEC8] transition-colors hover:border-[#D9BD83] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronRight className="h-3 w-3" />
        </motion.button>
        <motion.button
          type="button"
          onClick={() => onPageChange(totalPages)}
          disabled={safePage >= totalPages}
          aria-label="Last page"
          whileHover={safePage >= totalPages ? undefined : { y: -0.5 }}
          whileTap={safePage >= totalPages ? undefined : { scale: 0.92 }}
          transition={{ duration: 0.13 }}
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-[#D9BD83]/35 bg-[#121F15]/80 text-[#E6DEC8] transition-colors hover:border-[#D9BD83] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronsRight className="h-3 w-3" />
        </motion.button>
      </nav>

      <label className="flex items-center gap-1.5 text-[#D9BD83]/90">
        <span>{perPageLabel}</span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="cursor-pointer rounded-lg border border-[#D9BD83]/40 bg-[#121F15]/85 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#F0EBDD] transition-colors hover:border-[#D9BD83]/75 focus:border-[#D9BD83] focus:outline-none"
        >
          <option value={12}>12</option>
          <option value={24}>24</option>
          <option value={48}>48</option>
        </select>
      </label>
    </div>
  );
}
