import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Building2,
  Coins,
  FileBarChart2,
  FileText,
  History,
  Landmark,
  MinusCircle,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {
  buildTimelineGroups,
  filterAndSortTimeline,
  type TimelineFilter,
  type TimelineIconKind,
  type TimelineSort,
} from '../data/timeline';
import type { CompanyDataset } from '../data/types';

interface TimelineSectionProps {
  dataset: CompanyDataset;
  onInspect: (sourceIndex: number, triggerEl?: HTMLElement | null) => void;
}

const FILTERS: Array<{ id: TimelineFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'financials', label: 'Financials' },
  { id: 'people_capital', label: 'People & Capital' },
  { id: 'loans', label: 'Loans' },
  { id: 'flagged', label: 'Flagged' },
];

function renderNodeIcon(kind: TimelineIconKind) {
  const cls = 'h-3.5 w-3.5';
  switch (kind) {
    case 'incorporation':
      return <Building2 className={`${cls} text-brand`} aria-hidden="true" />;
    case 'accounts':
      return <FileBarChart2 className={`${cls} text-ink-body`} aria-hidden="true" />;
    case 'annual_return':
      return <FileText className={`${cls} text-ink-muted`} aria-hidden="true" />;
    case 'share_allotment':
      return <Coins className={`${cls} text-brand`} aria-hidden="true" />;
    case 'director_left':
      return <UserMinus className={`${cls} text-ink-muted`} aria-hidden="true" />;
    case 'director_joined':
      return <UserPlus className={`${cls} text-profit`} aria-hidden="true" />;
    case 'loan':
      return <Landmark className={`${cls} text-brand`} aria-hidden="true" />;
    case 'revised':
      return <History className={`${cls} text-info-fg`} aria-hidden="true" />;
    case 'flagged':
      return <AlertTriangle className={`${cls} text-warning-icon`} aria-hidden="true" />;
    case 'gap':
      return <MinusCircle className={`${cls} text-ink-muted`} aria-hidden="true" />;
  }
}

export function TimelineSection({ dataset, onInspect }: TimelineSectionProps) {
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [sort, setSort] = useState<TimelineSort>('oldest');

  const baseGroups = useMemo(() => buildTimelineGroups(dataset), [dataset]);
  const visibleGroups = useMemo(
    () => filterAndSortTimeline(baseGroups, filter, sort),
    [baseGroups, filter, sort],
  );

  const visibleCount = visibleGroups.reduce((sum, g) => sum + g.entries.length, 0);
  const unverifiedConcernsCount = dataset.issues.filter((i) => i.category === 'unverified').length;

  return (
    <section
      id="timeline"
      aria-labelledby="timeline-heading"
      className="scroll-mt-14 border-t border-border py-9 sm:py-12 print:break-before-page print:border-t-0 print:py-0"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="timeline-heading"
            className="font-serif text-[21px] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[24px]"
          >
            Company Timeline
          </h2>
          <p className="mt-1 text-[13.5px] text-ink-muted">
            Grouped by financial year, with each event’s exact filing date shown separately.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSort((prev) => (prev === 'oldest' ? 'newest' : 'oldest'))}
          className="no-print inline-flex min-h-[38px] w-fit cursor-pointer items-center gap-1.5 rounded-[var(--button-radius)] border border-control-border bg-surface px-3 text-[12.5px] font-medium text-ink transition-colors duration-[var(--duration-fast)] hover:bg-surface-muted"
          aria-label={`Sort timeline: currently ${sort === 'oldest' ? 'oldest first' : 'newest first'}`}
        >
          <ArrowDownUp className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          <span>{sort === 'oldest' ? 'Oldest first' : 'Newest first'}</span>
        </button>
      </div>

      {/* Calm, minimal filter row */}
      <div
        role="group"
        aria-label="Filter timeline events"
        className="no-print mt-5 flex flex-wrap items-center gap-2"
      >
        {FILTERS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.id)}
              className={`min-h-[36px] cursor-pointer rounded-[var(--badge-radius)] border px-3 text-[12.5px] font-medium transition-colors duration-[var(--duration-fast)] ${
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-border-strong bg-surface text-ink-body hover:bg-surface-muted'
              }`}
            >
              {item.label}
            </button>
          );
        })}
        <span className="ml-1 text-[12px] text-ink-muted tabular-nums" aria-live="polite">
          {filter === 'flagged' && unverifiedConcernsCount > 0
            ? `${visibleCount} ${visibleCount === 1 ? 'filing' : 'filings'} (${unverifiedConcernsCount} ${unverifiedConcernsCount === 1 ? 'concern' : 'concerns'})`
            : `${visibleCount} ${visibleCount === 1 ? 'item' : 'items'}`}
        </span>
      </div>

      {/* Timeline body */}
      {visibleGroups.length === 0 ? (
        <div className="mt-6 border-t border-b border-border py-8 text-[14px] text-ink-muted">
          <p>No timeline events match this filter.</p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-3 inline-flex min-h-[36px] cursor-pointer items-center rounded-[var(--button-radius)] border border-control-border bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-surface-muted"
          >
            Show all events
          </button>
        </div>
      ) : (
        <div className="mt-6 border-t border-border-strong print:mt-2">
          {visibleGroups.map((group) => (
            <div
              key={group.financialYear}
              className="print-avoid-break border-b border-border py-5 md:grid md:grid-cols-[152px_1fr] md:gap-8 md:py-6 print:grid print:grid-cols-[118px_1fr] print:gap-4 print:py-1.5"
            >
              {/* FY rail */}
              <div className="mb-3 md:mb-0 print:mb-0">
                <h3 className="font-sans text-[14px] font-semibold text-ink tabular-nums print:text-[12px]">
                  {group.financialYear === 'Undated' ? 'Undated filings' : `FY ${group.financialYear}`}
                </h3>
                <p className="mt-0.5 text-[12px] text-ink-muted print:text-[10px]">{group.periodLabel}</p>
              </div>

              {/* Vertical connector + milestones (ml-3 keeps circular icons fully inside print & mobile bounds) */}
              <ol className="relative ml-3 space-y-4 border-l border-border-strong pl-6 sm:pl-7 print:space-y-1.5 print:pl-6">
                {group.entries.map((entry) => {
                  const recIndex = entry.key.startsWith('rec-')
                    ? Number(entry.key.slice(4))
                    : null;
                  return (
                    <li
                      key={entry.key}
                      className={`relative print-avoid-break ${
                        entry.isFlagged
                          ? '-ml-2 rounded-[var(--radius-xs)] bg-warning-bg/35 px-3 py-2.5 print:py-1.5'
                          : entry.isGap
                            ? 'py-0.5'
                            : ''
                      }`}
                    >
                      {/* Node icon centered on vertical connector */}
                      <span
                        className={`absolute top-1 flex h-6 w-6 items-center justify-center rounded-full border bg-canvas print:bg-white ${
                          entry.isFlagged
                            ? '-left-[29px] border-warning-icon/60 bg-warning-bg sm:-left-[33px] print:-left-[29px]'
                            : entry.isGap
                              ? '-left-[37px] border-dashed border-[#94A3B8] sm:-left-[41px] print:-left-[37px]'
                              : '-left-[37px] border-border-strong sm:-left-[41px] print:-left-[37px]'
                        }`}
                      >
                        {renderNodeIcon(entry.icon)}
                      </span>

                      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span
                            className={`text-[14px] leading-snug ${
                              entry.isSuperseded
                                ? 'font-medium text-ink-muted'
                                : entry.isGap
                                  ? 'font-medium text-ink-muted'
                                  : 'font-semibold text-ink'
                            }`}
                          >
                            {entry.title}
                          </span>

                          {entry.badge && (
                            <span
                              className={`inline-flex items-center rounded-[var(--badge-radius)] border px-1.5 py-0.5 text-[11px] font-medium leading-none ${
                                entry.badge.tone === 'warning'
                                  ? 'border-warning-icon/40 bg-warning-bg text-warning-fg'
                                  : entry.badge.tone === 'info'
                                    ? 'border-info-fg/30 bg-info-bg text-info-fg'
                                    : 'border-border-strong bg-surface-muted text-ink-muted'
                              }`}
                            >
                              {entry.badge.label}
                            </span>
                          )}
                        </div>

                        {/* Filing date + clickable source filing ID */}
                        <div className="flex shrink-0 flex-wrap items-center gap-2 text-[12px] text-ink-muted tabular-nums">
                          {entry.filedLabel && <span>{entry.filedLabel}</span>}
                          {entry.filingId && recIndex !== null && (
                            <button
                              type="button"
                              onClick={(e) => onInspect(recIndex, e.currentTarget)}
                              aria-label={`Inspect filing ${entry.filingId}`}
                              className="cursor-pointer rounded-[var(--badge-radius)] font-mono text-[11.5px] font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink hover:decoration-ink print:no-underline print:text-ink-muted"
                            >
                              {entry.filingId}
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-1 text-[13.5px] leading-relaxed text-ink-body [overflow-wrap:anywhere] print:mt-0.5 print:text-[11.5px] print:leading-snug">
                        {entry.detail}
                      </p>

                      {entry.crossPeriodNote && (
                        <p className="mt-1 text-[12px] text-ink-muted">
                          {entry.crossPeriodNote}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
