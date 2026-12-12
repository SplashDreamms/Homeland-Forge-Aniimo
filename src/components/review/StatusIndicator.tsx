import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  Hourglass,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { AuditStatus, FieldStatus, HistoryEntry } from '../../db/types';
import type { ReviewTranslationBundle } from '../../i18n/reviewTranslations';

export function auditStatusDotClass(status: AuditStatus): string {
  switch (status) {
    case 'verified':
      return 'bg-[#829477]';
    case 'partially_verified':
      return 'bg-[#D9BD83]';
    case 'in_review':
      return 'bg-[#A9B99A]';
    case 'awaiting_confirmation':
      return 'bg-[#D9BD83]';
    case 'incorrect':
      return 'bg-[#C58E72]';
    case 'unreviewed':
    default:
      return 'bg-[#B7B9A7]/50';
  }
}

export function auditStatusTextClass(status: AuditStatus): string {
  switch (status) {
    case 'verified':
      return 'text-[#A9B99A]';
    case 'partially_verified':
    case 'awaiting_confirmation':
      return 'text-[#D9BD83]';
    case 'incorrect':
      return 'text-[#C58E72]';
    case 'in_review':
      return 'text-[#F0EBDD]';
    case 'unreviewed':
    default:
      return 'text-[#B7B9A7]';
  }
}

export function StatusReadout({
  status,
  t,
}: {
  status: AuditStatus;
  t: ReviewTranslationBundle;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${auditStatusTextClass(status)}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${auditStatusDotClass(status)}`} aria-hidden="true" />
      <span>{t.statuses[status]}</span>
    </span>
  );
}

export function ParchmentCardStatus({
  status,
  t,
}: {
  status: AuditStatus;
  t: ReviewTranslationBundle;
}) {
  let styleClass =
    'border-[#8C6438]/45 bg-[#DFC394]/75 text-[#4B2E14]';
  let Icon = HelpCircle;

  switch (status) {
    case 'verified':
      styleClass = 'border-[#5D7B2B]/60 bg-[#C7DA89] text-[#21360B]';
      Icon = CheckCircle2;
      break;
    case 'in_review':
    case 'partially_verified':
      styleClass = 'border-[#A17822]/60 bg-[#EDD073] text-[#452D06]';
      Icon = Hourglass;
      break;
    case 'awaiting_confirmation':
      styleClass = 'border-[#B07E20]/60 bg-[#F2CF6E] text-[#492D05]';
      Icon = AlertCircle;
      break;
    case 'incorrect':
      styleClass = 'border-[#96362C]/65 bg-[#E69386] text-[#4D120A]';
      Icon = XCircle;
      break;
    case 'unreviewed':
    default:
      styleClass = 'border-[#9A713E]/55 bg-[#E8CC95] text-[#4E2F10]';
      Icon = AlertCircle;
      break;
  }

  return (
    <span
      className={`inline-flex w-full items-center justify-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] ${styleClass}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span className="truncate">{t.statuses[status]}</span>
    </span>
  );
}

export function FieldStatusSelector({
  status,
  onChange,
  t,
}: {
  status: FieldStatus | undefined;
  onChange: (next: FieldStatus) => void;
  t: ReviewTranslationBundle;
}) {
  const current = status || 'imported';
  const buttons: Array<{ value: FieldStatus; label: string; icon: typeof Check; activeClass: string }> = [
    {
      value: 'confirmed',
      label: t.fieldStatuses.confirmed,
      icon: Check,
      activeClass: 'bg-[#829477]/25 text-[#A9B99A] border-[#829477]/60',
    },
    {
      value: 'pending',
      label: t.fieldStatuses.pending,
      icon: HelpCircle,
      activeClass: 'bg-[#D9BD83]/20 text-[#D9BD83] border-[#D9BD83]/60',
    },
    {
      value: 'incorrect',
      label: t.fieldStatuses.incorrect,
      icon: AlertTriangle,
      activeClass: 'bg-[#C58E72]/25 text-[#C58E72] border-[#C58E72]/60',
    },
  ];

  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Field verification">
      {buttons.map((btn) => {
        const Icon = btn.icon;
        const active = current === btn.value;
        return (
          <button
            key={btn.value}
            type="button"
            onClick={() => onChange(btn.value)}
            title={btn.label}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] transition-colors border ${
              active
                ? btn.activeClass
                : 'border-transparent text-[#B7B9A7]/70 hover:bg-[#334337]/60 hover:text-[#F0EBDD]'
            }`}
          >
            <Icon className="h-3 w-3" />
            <span className="hidden sm:inline">{btn.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function formatValuePreview(val: unknown): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val === 'string') return val.trim() === '' ? '""' : val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    const str = JSON.stringify(val);
    return str.length > 90 ? `${str.slice(0, 87)}...` : str;
  } catch {
    return String(val);
  }
}

export function RecordHistoryList({
  entries,
  onRestore,
  t,
}: {
  entries: HistoryEntry[];
  onRestore: (entryId: string) => void;
  t: ReviewTranslationBundle;
}) {
  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-[#829477]/20 bg-[#202D24]/70 px-4 py-6 text-center text-sm text-[#B7B9A7]">
        No edits recorded yet. Original imported v1.5.1 values are active.
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#829477]/15 rounded-2xl border border-[#829477]/22 bg-[#202D24]/70">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#B7B9A7]">
              <Clock className="h-3.5 w-3.5 text-[#D9BD83]" />
              <span className="tabular-nums text-[#F0EBDD]">
                {new Date(entry.timestamp).toLocaleString()}
              </span>
              <span>·</span>
              <span className="font-mono text-[#D9BD83]">{entry.field}</span>
              <span>·</span>
              <span>{entry.changeSource}</span>
            </div>
            <div className="text-xs text-[#B7B9A7]">
              <span className="text-[#C58E72] line-through">
                {formatValuePreview(entry.previousValue)}
              </span>
              <span className="mx-2 text-[#B7B9A7]">→</span>
              <span className="text-[#A9B99A]">{formatValuePreview(entry.newValue)}</span>
            </div>
            {entry.note && <p className="text-xs italic text-[#B7B9A7]/90">{entry.note}</p>}
          </div>

          {entry.field !== 'record' && (
            <button
              type="button"
              onClick={() => onRestore(entry.id)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-xl border border-[#D9BD83]/35 bg-[#29382D] px-2.5 py-1 text-xs font-medium text-[#D9BD83] transition-colors hover:bg-[#334337] sm:self-center"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t.actions.restoreVersion}</span>
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
