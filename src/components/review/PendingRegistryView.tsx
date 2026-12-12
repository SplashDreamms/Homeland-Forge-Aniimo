import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  History,
  Link2Off,
  CheckCircle2,
  Plus,
  Search,
} from 'lucide-react';
import { useDatabase } from '../../db/databaseStore';
import type { EntityType } from '../../db/types';
import type { ReviewTranslationBundle } from '../../i18n/reviewTranslations';
import {
  RecordHistoryList,
  StatusReadout,
} from './StatusIndicator';

interface PendingRegistryViewProps {
  t: ReviewTranslationBundle;
  onJumpToRecord: (entityType: EntityType, id: string) => void;
  onOpenCreateEvent: () => void;
}

type PendingIssueFilter = 'all' | 'broken_ref' | 'conflict' | 'missing_required' | 'incorrect' | 'optional';

interface PendingQueueEntry {
  key: string;
  entityType: EntityType;
  id: string;
  title: string;
  severity: 'error' | 'warning' | 'info';
  code: string;
  label: string;
  detail: string;
  statusLabel: string;
}

export function PendingRegistryView({
  t,
  onJumpToRecord,
  onOpenCreateEvent,
}: PendingRegistryViewProps) {
  const db = useDatabase();
  const [subtab, setSubtab] = useState<'pending' | 'events' | 'changelog'>('pending');
  const [issueFilter, setIssueFilter] = useState<PendingIssueFilter>('all');
  const [entityFilter, setEntityFilter] = useState<'all' | EntityType>('all');
  const [search, setSearch] = useState('');

  const queueEntries = useMemo<PendingQueueEntry[]>(() => {
    const rows: PendingQueueEntry[] = [];

    for (const item of db.items) {
      const ev = db.itemEvals.get(item.id);
      if (!ev) continue;
      for (const issue of ev.issues) {
        if (issue.code === 'missing_localizations' && issueFilter !== 'optional' && issueFilter !== 'all') {
          continue;
        }
        rows.push({
          key: `item_${item.id}_${issue.code}`,
          entityType: 'item',
          id: item.id,
          title: item.name.en,
          severity: issue.severity,
          code: issue.code,
          label: issue.label,
          detail: issue.detail,
          statusLabel: ev.computedStatus,
        });
      }
    }

    for (const recipe of db.recipes) {
      const ev = db.recipeEvals.get(recipe.id);
      if (!ev) continue;
      const outName = db.itemsById.get(recipe.output_item_id)?.name.en || recipe.output_item_id;
      for (const issue of ev.issues) {
        rows.push({
          key: `recipe_${recipe.id}_${issue.code}_${issue.brokenIngredientIndex ?? ''}`,
          entityType: 'recipe',
          id: recipe.id,
          title: `${outName} (${recipe.id})`,
          severity: issue.severity,
          code: issue.code,
          label: issue.label,
          detail: issue.detail,
          statusLabel: ev.computedStatus,
        });
      }
    }

    for (const fac of db.facilities) {
      const ev = db.facilityEvals.get(fac.id);
      if (!ev) continue;
      for (const issue of ev.issues) {
        rows.push({
          key: `fac_${fac.id}_${issue.code}`,
          entityType: 'facility',
          id: fac.id,
          title: fac.name.en,
          severity: issue.severity,
          code: issue.code,
          label: issue.label,
          detail: issue.detail,
          statusLabel: ev.computedStatus,
        });
      }
    }

    for (const evt of db.events) {
      const ev = db.eventEvals.get(evt.id);
      if (!ev) continue;
      for (const issue of ev.issues) {
        rows.push({
          key: `event_${evt.id}_${issue.code}`,
          entityType: 'event',
          id: evt.id,
          title: evt.name.en,
          severity: issue.severity,
          code: issue.code,
          label: issue.label,
          detail: issue.detail,
          statusLabel: ev.computedStatus,
        });
      }
    }

    return rows;
  }, [db.items, db.recipes, db.facilities, db.events, db.itemEvals, db.recipeEvals, db.facilityEvals, db.eventEvals, db.itemsById, issueFilter]);

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queueEntries.filter((row) => {
      if (entityFilter !== 'all' && row.entityType !== entityFilter) return false;

      if (issueFilter === 'broken_ref') {
        if (!row.code.includes('broken') && row.code !== 'missing_facility') return false;
      } else if (issueFilter === 'conflict') {
        if (!row.code.includes('conflict') && !row.code.includes('mismatch')) return false;
      } else if (issueFilter === 'missing_required') {
        if (row.severity !== 'error') return false;
      } else if (issueFilter === 'incorrect') {
        if (row.statusLabel !== 'incorrect') return false;
      } else if (issueFilter === 'optional') {
        if (row.severity !== 'info') return false;
      } else {
        if (row.code === 'missing_localizations' && !q) return false;
      }

      if (q) {
        return (
          row.title.toLowerCase().includes(q) ||
          row.id.toLowerCase().includes(q) ||
          row.label.toLowerCase().includes(q) ||
          row.detail.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [queueEntries, entityFilter, issueFilter, search]);

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-hidden">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9BD83]/25 pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubtab('pending')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              subtab === 'pending'
                ? 'border border-[#D9BD83]/55 bg-[#2A3D25] text-[#F5E6C4]'
                : 'text-[#D9BD83]/80 hover:bg-[#1E3021] hover:text-[#F5E6C4]'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{t.common.pendingSubtab}</span>
            <span className="font-mono tabular-nums text-[#D9BD83]">
              ({db.metrics.pendingIssuesCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubtab('events')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              subtab === 'events'
                ? 'border border-[#D9BD83]/55 bg-[#2A3D25] text-[#F5E6C4]'
                : 'text-[#D9BD83]/80 hover:bg-[#1E3021] hover:text-[#F5E6C4]'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>{t.common.eventsSubtab}</span>
            <span className="font-mono tabular-nums">({db.events.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubtab('changelog')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              subtab === 'changelog'
                ? 'border border-[#D9BD83]/55 bg-[#2A3D25] text-[#F5E6C4]'
                : 'text-[#D9BD83]/80 hover:bg-[#1E3021] hover:text-[#F5E6C4]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>{t.common.changelogSubtab}</span>
            <span className="font-mono tabular-nums">({db.overlay.history.length})</span>
          </button>
        </div>

        {subtab === 'events' && (
          <button
            type="button"
            onClick={onOpenCreateEvent}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#F0D99C]/75 bg-gradient-to-b from-[#DFC384] to-[#C29C52] px-2.5 py-1 text-xs font-bold text-[#221307] hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.actions.newEvent}</span>
          </button>
        )}
      </div>

      {subtab === 'pending' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#D9BD83]/75" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.filters.searchPlaceholder}
                className="w-full rounded border border-[#D9BD83]/45 bg-[#101D13]/85 py-1.5 pr-3 pl-8 text-xs text-[#F5EEDB] placeholder-[#B7B9A7]/65 focus:border-[#D9BD83] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value as 'all' | EntityType)}
                className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB]"
              >
                <option value="all">All Entities</option>
                <option value="recipe">Recipes</option>
                <option value="item">Items</option>
                <option value="facility">Facilities</option>
                <option value="event">Events</option>
              </select>

              <select
                value={issueFilter}
                onChange={(e) => setIssueFilter(e.target.value as PendingIssueFilter)}
                className="rounded border border-[#D9BD83]/40 bg-[#101D13]/85 px-2.5 py-1.5 text-xs text-[#F5EEDB]"
              >
                <option value="all">Actionable Issues (Errors + Warnings)</option>
                <option value="broken_ref">Broken References ({db.metrics.brokenIngredientRefsCount})</option>
                <option value="missing_required">Missing Required / Errors</option>
                <option value="conflict">Source Conflicts / Mismatches</option>
                <option value="incorrect">Marked Incorrect</option>
                <option value="optional">Missing Localizations / Info (245+)</option>
              </select>
            </div>
          </div>

          <div className="forest-scroll min-h-0 flex-1 overflow-y-auto rounded border border-[#D9BD83]/30 bg-[#101D13]/90">
            <div className="sticky top-0 z-10 border-b border-[#D9BD83]/20 bg-[#17281B] px-3.5 py-2 text-xs text-[#B7B9A7]">
              Showing <span className="font-mono font-semibold tabular-nums text-[#F0EBDD]">{filteredQueue.length}</span> queued entries
            </div>
            {filteredQueue.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-[#B7B9A7]">
                {t.common.noResults}
              </div>
            ) : (
              <div className="divide-y divide-[#829477]/15">
                {filteredQueue.slice(0, 200).map((entry) => (
                  <div
                    key={entry.key}
                    className="flex flex-col gap-2 px-4 py-2.5 transition-colors hover:bg-[#1E3021] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            entry.severity === 'error'
                              ? 'bg-[#C58E72]'
                              : entry.severity === 'warning'
                                ? 'bg-[#D9BD83]'
                                : 'bg-[#829477]'
                          }`}
                        />
                        <span className="uppercase tracking-wider text-[10px] font-semibold text-[#B7B9A7]">
                          {entry.entityType}
                        </span>
                        <span className="font-semibold text-[#F5EEDB]">{entry.title}</span>
                        <span className="font-mono text-[11px] text-[#B7B9A7]">{entry.id}</span>
                      </div>
                      <p className="text-xs font-medium text-[#D9BD83]">{entry.label}</p>
                      <p className="text-[11px] text-[#B7B9A7]">{entry.detail}</p>
                    </div>

                    {entry.entityType !== 'event' ? (
                      <button
                        type="button"
                        onClick={() => onJumpToRecord(entry.entityType, entry.id)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded border border-[#D9BD83]/40 bg-[#1B2B1E] px-3 py-1 text-xs font-medium text-[#D9BD83] hover:bg-[#273E2B] sm:self-center"
                      >
                        {entry.code.includes('broken') && (
                          <Link2Off className="h-3.5 w-3.5 text-[#C58E72]" />
                        )}
                        <span>Inspect</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSubtab('events')}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded border border-[#D9BD83]/40 bg-[#1B2B1E] px-3 py-1 text-xs font-medium text-[#D9BD83] hover:bg-[#273E2B] sm:self-center"
                      >
                        <span>View Event</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subtab === 'events' && (
        <div className="forest-scroll min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {db.events.map((evt) => {
            const evEval = db.eventEvals.get(evt.id);
            const linkedItems = db.items.filter((i) => i.event_id === evt.id);
            const linkedRecipes = db.recipes.filter((r) => r.event_id === evt.id);

            return (
              <div
                key={evt.id}
                className="space-y-4 rounded-md border border-[#8E5D2D]/60 bg-[#122015]/90 p-4 text-[#F0EBDD]"
              >
                <div className="flex flex-col gap-3 border-b border-[#D9BD83]/20 pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-display-book text-2xl font-bold text-[#F5E6C4]">
                        {evt.name.en}
                      </h3>
                      {evEval && <StatusReadout status={evEval.computedStatus} t={t} />}
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-[#B7B9A7]">
                      ID: {evt.id} · RV {evt.motorhome_level_required ?? 'null'}+ ·{' '}
                      {evt.story_requirement || 'No story gate'}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-[#D9BD83]">
                      {evt.start_date} → {evt.end_date_server_time || 'null'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      db.setRecordAuditStatus('event', evt.id, 'verified', 'Event reviewed')
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#829477] px-3 py-1.5 text-xs font-semibold text-[#18221C] hover:bg-[#A9B99A]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t.actions.markComplete}</span>
                  </button>
                </div>

                {evt.conflicts && evt.conflicts.length > 0 && (
                  <div className="space-y-1.5 rounded border border-[#C58E72]/50 bg-[#281814]/85 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E8A793]">
                      <AlertTriangle className="h-4 w-4" />
                      <span>Source Conflicts Requiring In-Game Verification</span>
                    </div>
                    {evt.conflicts.map((c, idx) => (
                      <div key={idx} className="space-y-0.5 text-xs text-[#F0EBDD]">
                        <div className="font-mono text-[#D9BD83]">{c.field}</div>
                        <p className="text-[#D8D3C2]">
                          Source A: <span className="text-[#F5EEDB]">{c.source_a}</span> · Source B:{' '}
                          <span className="text-[#F5EEDB]">{c.source_b}</span>
                        </p>
                        {c.resolution && <p className="italic text-[#B7B9A7]">{c.resolution}</p>}
                      </div>
                    ))}
                    {evt.timezone_note && (
                      <p className="border-t border-[#829477]/15 pt-1.5 text-xs text-[#B7B9A7]">
                        Timezone Note: {evt.timezone_note}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded border border-[#D9BD83]/25 bg-[#1B2B1E] p-3">
                    <div className="text-xs font-semibold text-[#D9BD83]">
                      Linked Catalog Coverage
                    </div>
                    <p className="mt-1 text-xs tabular-nums text-[#F0EBDD]">
                      {linkedItems.length} event items · {linkedRecipes.length} season order recipes
                    </p>
                  </div>

                  {evt.magical_crops && (
                    <div className="rounded border border-[#D9BD83]/25 bg-[#1B2B1E] p-3 md:col-span-2">
                      <div className="text-xs font-semibold text-[#D9BD83]">Magical Crops</div>
                      <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                        {evt.magical_crops.map((crop) => (
                          <div key={crop.item_id} className="text-xs text-[#B7B9A7]">
                            <button
                              type="button"
                              onClick={() => onJumpToRecord('item', crop.item_id)}
                              className="cursor-pointer font-semibold text-[#F0EBDD] underline decoration-[#829477]/50 hover:text-[#D9BD83]"
                            >
                              {crop.item_id}
                            </button>
                            <div className="tabular-nums">
                              Seed: {crop.seed_cost} {crop.seed_currency} · Yield: {crop.yield_per_seed} · Growth:{' '}
                              {crop.growth_time_minutes}m (conflict)
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {evt.phases && (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded border border-[#D9BD83]/25 bg-[#1B2B1E] p-3">
                      <div className="text-xs font-semibold text-[#D9BD83]">Event Phases</div>
                      <ul className="mt-1.5 space-y-1.5 text-xs">
                        {evt.phases.map((p) => (
                          <li key={p.id} className="text-[#B7B9A7]">
                            <span className="font-mono font-semibold text-[#F0EBDD]">{p.id}</span>{' '}
                            <span className="tabular-nums">
                              ({p.start.slice(0, 10)} → {p.end.slice(0, 10)})
                            </span>
                            <div className="text-[11px] text-[#A9B99A]">{p.features.join(' · ')}</div>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {evt.shop_formula_notes && (
                      <div className="rounded border border-[#D9BD83]/25 bg-[#1B2B1E] p-3">
                        <div className="text-xs font-semibold text-[#D9BD83]">
                          Shop Formula Notes
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs">
                          {evt.shop_formula_notes.map((f) => (
                            <li key={f.name} className="flex justify-between text-[#F0EBDD]">
                              <span>{f.name}</span>
                              <span className="font-mono tabular-nums text-[#D9BD83]">
                                {f.price} Jelly Beans
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subtab === 'changelog' && (
        <div className="forest-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <RecordHistoryList
            entries={db.overlay.history}
            onRestore={db.restoreHistoryEntry}
            t={t}
          />
        </div>
      )}
    </div>
  );
}
