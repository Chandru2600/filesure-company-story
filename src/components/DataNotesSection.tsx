import { ChevronRight } from 'lucide-react';
import {
  DATA_NOTE_GROUPS,
  explainIssue,
  formatActionLabel,
  formatFilingStatusLabel,
} from '../data/audit';
import { formatInr } from '../data/format';
import type { CompanyDataset, NormalizedFiling } from '../data/types';

interface DataNotesSectionProps {
  dataset: CompanyDataset;
  onInspect: (sourceIndex: number, triggerEl?: HTMLElement | null) => void;
}

function summarizeRawValues(rec: NormalizedFiling): string {
  const raw = rec.raw;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return String(raw);
  }
  const obj = raw as Record<string, unknown>;
  if (rec.form === 'Accounts') {
    const unit = obj.unit ? ` ${String(obj.unit)}` : '';
    return `rev ${String(obj.revenue ?? '—')}${unit} · profit ${String(obj.profit ?? '—')}${unit}${
      obj.note ? ` · "${String(obj.note)}"` : ''
    }`;
  }
  if (rec.form === 'Annual return') {
    return `shareholders ${String(obj.shareholders ?? '—')}`;
  }
  if (rec.form === 'Incorporation') {
    const dirs = Array.isArray(obj.directors) ? obj.directors.join(', ') : '—';
    return `capital_inr ${String(obj.capital_inr ?? '—')} · ${dirs}`;
  }
  if (rec.form === 'Share allotment') {
    return `${String(obj.shares ?? '—')} shares · raised_inr ${String(obj.raised_inr ?? '—')}`;
  }
  if (rec.form === 'Loan registered' || rec.form === 'Loan repaid') {
    return `${String(obj.lender ?? '—')} · amount_inr ${String(obj.amount_inr ?? '—')}`;
  }
  if (rec.form === 'Director left' || rec.form === 'Director joined') {
    return String(obj.name ?? '—');
  }
  return Object.entries(obj)
    .filter(([k]) => !['id', 'form', 'filed', 'financial_year'].includes(k))
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(' · ') || '—';
}

function statusPillClasses(status: NormalizedFiling['status']): string {
  switch (status) {
    case 'duplicate_merged':
    case 'invalid':
      return 'border-issue-fg/30 bg-issue-bg text-issue-fg';
    case 'revised':
      return 'border-info-fg/30 bg-info-bg text-info-fg';
    case 'superseded':
      return 'border-border-strong bg-surface-muted text-ink-muted';
    default:
      return 'border-border-strong bg-surface text-ink-muted';
  }
}

export function DataNotesSection({ dataset, onInspect }: DataNotesSectionProps) {
  const unverifiedCount = dataset.issues.filter((i) => i.category === 'unverified').length;
  const unverifiedFilingsCount = new Set(
    dataset.issues.filter((i) => i.category === 'unverified').flatMap((i) => i.filingIds),
  ).size;
  const mergedCount = dataset.filings.filter((f) => f.status === 'duplicate_merged').length;

  const groupedExplanations = DATA_NOTE_GROUPS.map((group) => ({
    ...group,
    items: dataset.issues
      .map((issue) => explainIssue(issue, dataset.thresholds))
      .filter((exp) => exp.group === group.key),
  })).filter((g) => g.items.length > 0);

  return (
    <section
      id="data-notes"
      aria-labelledby="data-notes-heading"
      className="scroll-mt-14 border-t border-border py-9 sm:py-12 print:break-inside-avoid print:border-t-0 print:py-1.5"
    >
      <h2
        id="data-notes-heading"
        className="font-serif text-[21px] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[24px]"
      >
        Data Notes &amp; Source Records
      </h2>
      <p className="mt-1.5 text-[13.5px] text-ink-muted print:mt-0.5 print:text-[11px]">
        {unverifiedCount} verification {unverifiedCount === 1 ? 'concern' : 'concerns'} ({unverifiedFilingsCount}{' '}
        {unverifiedFilingsCount === 1 ? 'filing' : 'filings'}) · {mergedCount}{' '}
        {mergedCount === 1 ? 'duplicate' : 'duplicates'} merged · {dataset.rawCount} original records preserved.{' '}
        <span className="print:hidden">Expand any section below to audit details.</span>
        <span className="hidden print:inline">Summary below; full JSON and {dataset.transformations.length} logged actions are inspectable in the interactive report.</span>
      </p>

      {/* Print-only concise data-handling summary (replaces collapsed interactive accordions) */}
      <dl className="hidden print:mt-2 print:grid print:grid-cols-2 print:gap-x-6 print:gap-y-1.5 print:border-y print:border-slate-300 print:py-2 print:text-[10.5px] print:leading-snug">
        {groupedExplanations.map((group) => (
          <div key={group.key} className="min-w-0">
            <dt className="font-semibold text-ink">
              {group.label} ({group.items.length})
            </dt>
            <dd className="text-ink-muted">
              {group.items.map((item) => item.issue.title).join('; ')}
            </dd>
          </div>
        ))}
        <div className="col-span-2 pt-0.5 text-ink-muted">
          <strong className="font-semibold text-ink">Threshold note:</strong>{' '}
          Adjacent-year revenue swings of {dataset.thresholds.suspiciousUnitChangeFactor}× or more trigger a
          review flag. This is a heuristic check, not proof of an incorrect filing; original values are never altered.
        </div>
      </dl>

      <div className="mt-6 divide-y divide-border border-t border-b border-border-strong print:mt-2 print:border-0">
        {/* 1. Data Notes (collapsed by default) */}
        <details className="group">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-left transition-colors duration-[var(--duration-fast)] hover:bg-surface-muted/50 print:min-h-[30px] print:py-1.5 [&::-webkit-details-marker]:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              <ChevronRight
                className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-open:rotate-90"
                aria-hidden="true"
              />
              <span className="text-[15px] font-semibold text-ink">
                Data Notes — Issues &amp; Handling Decisions
              </span>
            </div>
            <span className="shrink-0 font-mono text-[12px] text-ink-muted tabular-nums">
              {dataset.issues.length} {dataset.issues.length === 1 ? 'note' : 'notes'}
            </span>
          </summary>

          <div className="space-y-6 pb-6 pl-6 pr-1 pt-2 sm:pl-7">
            {groupedExplanations.map((group) => (
              <div key={group.key} className="print-avoid-break">
                <h3 className="font-sans text-[13px] font-semibold uppercase tracking-[0.06em] text-ink">
                  {group.label}
                </h3>
                <p className="mt-0.5 text-[12.5px] text-ink-muted">{group.description}</p>

                <ul className="mt-3 divide-y divide-border border-t border-border">
                  {group.items.map(({ issue, whatFound, whyItMatters, howHandled, whatRemainsUncertain }) => (
                    <li key={issue.id} className="print-avoid-break py-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-[14px] font-semibold text-ink">{issue.title}</p>
                        {issue.sourceIndices.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {issue.sourceIndices.map((idx) => {
                              const rec = dataset.filings.find((f) => f.sourceIndex === idx);
                              const label = rec?.id ?? `#${idx}`;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={(e) => onInspect(idx, e.currentTarget)}
                                  className="inline-flex min-h-[28px] cursor-pointer items-center rounded-[var(--badge-radius)] border border-control-border bg-surface px-2 font-mono text-[11.5px] text-ink hover:bg-surface-muted"
                                  aria-label={`Inspect filing ${label} (source record ${idx})`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-[13px] leading-relaxed sm:grid-cols-2">
                        <div>
                          <dt className="text-[11.5px] font-semibold text-ink-muted">What was found</dt>
                          <dd className="text-ink-body">{whatFound}</dd>
                        </div>
                        <div>
                          <dt className="text-[11.5px] font-semibold text-ink-muted">Why it matters</dt>
                          <dd className="text-ink-body">{whyItMatters}</dd>
                        </div>
                        <div>
                          <dt className="text-[11.5px] font-semibold text-ink-muted">How it was handled</dt>
                          <dd className="text-ink-body">{howHandled}</dd>
                        </div>
                        <div>
                          <dt className="text-[11.5px] font-semibold text-ink-muted">What remains uncertain</dt>
                          <dd className="text-ink-body">{whatRemainsUncertain}</dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {/* Transparent threshold explanation */}
            <div className="print-avoid-break border-l-2 border-brand bg-surface px-4 py-3 text-[13px] leading-relaxed text-ink-body">
              <h3 className="font-sans text-[13px] font-semibold text-ink">
                About the {dataset.thresholds.suspiciousUnitChangeFactor}× Anomaly Detection Threshold
              </h3>
              <p className="mt-1">
                To flag possible unit-label mistakes without modifying data, adjacent financial years are
                compared automatically. Any revenue drop or rise of{' '}
                <strong className="font-medium text-ink tabular-nums">
                  {dataset.thresholds.suspiciousUnitChangeFactor}× or more
                </strong>{' '}
                raises an unverified review flag. In Indian filings, switches between rupees, lakhs, and
                crores span 100× boundaries, so a {dataset.thresholds.suspiciousUnitChangeFactor}× check catches
                large slips without flagging normal 2×–5× changes.
              </p>
              <p className="mt-1.5 text-[12.5px] text-ink-muted">
                <strong>Limitations:</strong> This is a heuristic check, not proof of an incorrect filing.
                An extreme genuine business shock of {dataset.thresholds.suspiciousUnitChangeFactor}× or more
                would also be flagged for human review, while smaller unit errors below that threshold would
                not trigger it. Margin closeness (within {dataset.thresholds.similarMarginSpreadPctPoints} percentage
                points) is shown strictly as supporting context.
              </p>
            </div>
          </div>
        </details>

        {/* 2. Transformation Log (collapsed by default) */}
        <details className="group">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-left transition-colors duration-[var(--duration-fast)] hover:bg-surface-muted/50 print:min-h-[30px] print:py-1.5 [&::-webkit-details-marker]:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              <ChevronRight
                className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-open:rotate-90"
                aria-hidden="true"
              />
              <span className="text-[15px] font-semibold text-ink">
                Transformation Log
              </span>
            </div>
            <span className="shrink-0 font-mono text-[12px] text-ink-muted tabular-nums">
              {dataset.transformations.length} actions
            </span>
          </summary>

          <div className="pb-6 pl-0 pt-2 sm:pl-7">
            <p className="mb-3 text-[12.5px] text-ink-muted">
              Generated directly from the data-processing step. Every normalised value traces back to its
              original record.
            </p>

            {dataset.transformations.length === 0 ? (
              <p className="text-[13.5px] text-ink-muted">No transformations were required.</p>
            ) : (
              <>
                <div className="hidden overflow-x-auto border border-border bg-surface md:block">
                  <table className="w-full border-collapse text-left text-[12.5px]">
                    <caption className="sr-only">
                      Log of every data normalisation and conversion applied to source records
                    </caption>
                    <thead>
                      <tr className="border-b border-border bg-canvas text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        <th scope="col" className="py-2 pl-3 pr-2">Record</th>
                        <th scope="col" className="px-2 py-2">Action</th>
                        <th scope="col" className="px-2 py-2">Field</th>
                        <th scope="col" className="px-2 py-2">Original</th>
                        <th scope="col" className="px-2 py-2">Processed</th>
                        <th scope="col" className="py-2 pl-2 pr-3">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {dataset.transformations.map((tx, i) => (
                        <tr key={`${tx.sourceIndex}-${tx.action}-${tx.field}-${i}`}>
                          <td className="whitespace-nowrap py-2 pl-3 pr-2">
                            <button
                              type="button"
                              onClick={(e) => onInspect(tx.sourceIndex, e.currentTarget)}
                              className="cursor-pointer font-mono text-[11.5px] font-medium text-brand underline underline-offset-2 hover:text-ink"
                            >
                              {tx.filingId ?? `#${tx.sourceIndex}`}
                            </button>
                            <span className="ml-1 font-mono text-[10.5px] text-ink-muted">
                              #{tx.sourceIndex}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2 font-medium text-ink">
                            {formatActionLabel(tx.action)}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2 font-mono text-[11.5px] text-ink-muted">
                            {tx.field}
                          </td>
                          <td className="px-2 py-2 font-mono text-[11.5px] text-ink-body [overflow-wrap:anywhere]">
                            {tx.before}
                          </td>
                          <td className="px-2 py-2 font-mono text-[11.5px] text-ink [overflow-wrap:anywhere]">
                            {tx.action === 'unit_converted' && /^-?\d+(\.\d+)? INR$/.test(tx.after)
                              ? formatInr(tx.after.replace(' INR', ''))
                              : tx.after}
                          </td>
                          <td className="py-2 pl-2 pr-3 text-ink-muted">{tx.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile/compact list */}
                <ul className="divide-y divide-border border border-border bg-surface md:hidden">
                  {dataset.transformations.map((tx, i) => (
                    <li key={`${tx.sourceIndex}-${tx.action}-${tx.field}-${i}`} className="px-3.5 py-3 text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{formatActionLabel(tx.action)}</span>
                        <button
                          type="button"
                          onClick={(e) => onInspect(tx.sourceIndex, e.currentTarget)}
                          className="cursor-pointer font-mono text-[11.5px] font-medium text-brand underline underline-offset-2"
                        >
                          {tx.filingId ?? `#${tx.sourceIndex}`} (#{tx.sourceIndex})
                        </button>
                      </div>
                      <p className="mt-1 font-mono text-[11.5px] text-ink-body [overflow-wrap:anywhere]">
                        {tx.field}: {tx.before} →{' '}
                        {tx.action === 'unit_converted' && /^-?\d+(\.\d+)? INR$/.test(tx.after)
                          ? formatInr(tx.after.replace(' INR', ''))
                          : tx.after}
                      </p>
                      <p className="mt-0.5 text-[12px] text-ink-muted">{tx.reason}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </details>

        {/* 3. All Original Source Records (collapsed by default) */}
        <details className="group">
          <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-left transition-colors duration-[var(--duration-fast)] hover:bg-surface-muted/50 print:min-h-[30px] print:py-1.5 [&::-webkit-details-marker]:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              <ChevronRight
                className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-open:rotate-90"
                aria-hidden="true"
              />
              <span className="text-[15px] font-semibold text-ink">
                Original Source Records
              </span>
            </div>
            <span className="shrink-0 font-mono text-[12px] text-ink-muted tabular-nums">
              {dataset.rawCount} records
            </span>
          </summary>

          <div className="pb-6 pl-0 pt-2 sm:pl-7">
            <p className="mb-3 text-[12.5px] text-ink-muted">
              Every record from <code className="font-mono text-[11.5px]">filings.json</code> is shown
              verbatim in its original array order—including duplicates and superseded filings.
            </p>

            <div className="hidden overflow-x-auto border border-border bg-surface md:block">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <caption className="sr-only">
                  All {dataset.rawCount} original source records verbatim with original dates and values
                </caption>
                <thead>
                  <tr className="border-b border-border bg-canvas text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                    <th scope="col" className="py-2 pl-3 pr-2">#</th>
                    <th scope="col" className="px-2 py-2">ID</th>
                    <th scope="col" className="px-2 py-2">Form</th>
                    <th scope="col" className="px-2 py-2">Original Date</th>
                    <th scope="col" className="px-2 py-2">FY</th>
                    <th scope="col" className="px-2 py-2">Original Values</th>
                    <th scope="col" className="px-2 py-2">Status</th>
                    <th scope="col" className="no-print py-2 pl-2 pr-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dataset.filings.map((rec) => (
                    <tr key={rec.sourceIndex} className="hover:bg-surface-muted/50">
                      <td className="whitespace-nowrap py-2 pl-3 pr-2 font-mono text-[11.5px] text-ink-muted">
                        {rec.sourceIndex}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 font-mono text-[12px] font-medium text-ink">
                        {rec.id ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-ink-body">
                        {rec.form ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 font-mono text-[11.5px] text-ink-body">
                        {rec.filed.raw ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 font-mono text-[11.5px] text-ink-muted">
                        {rec.reportedFy ?? '—'}
                      </td>
                      <td className="px-2 py-2 text-[12px] text-ink-muted [overflow-wrap:anywhere]">
                        {summarizeRawValues(rec)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        <span
                          className={`inline-flex rounded-[var(--badge-radius)] border px-1.5 py-0.5 text-[11px] font-medium leading-none ${statusPillClasses(rec.status)}`}
                        >
                          {formatFilingStatusLabel(rec.status)}
                        </span>
                      </td>
                      <td className="no-print whitespace-nowrap py-2 pl-2 pr-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => onInspect(rec.sourceIndex, e.currentTarget)}
                          className="cursor-pointer text-[12px] font-medium text-brand underline underline-offset-2 hover:text-ink"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked source records */}
            <ul className="divide-y divide-border border border-border bg-surface md:hidden">
              {dataset.filings.map((rec) => (
                <li key={rec.sourceIndex} className="px-3.5 py-3 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-semibold text-ink">
                      #{rec.sourceIndex} · {rec.id ?? 'No ID'}
                    </span>
                    <span
                      className={`inline-flex rounded-[var(--badge-radius)] border px-1.5 py-0.5 text-[11px] font-medium leading-none ${statusPillClasses(rec.status)}`}
                    >
                      {formatFilingStatusLabel(rec.status)}
                    </span>
                  </div>
                  <p className="mt-1 text-ink-body">
                    {rec.form ?? 'Unknown form'} · <span className="font-mono text-[11.5px]">{rec.filed.raw ?? '—'}</span>
                    {rec.reportedFy ? ` · FY ${rec.reportedFy}` : ''}
                  </p>
                  <p className="mt-0.5 text-[12px] text-ink-muted [overflow-wrap:anywhere]">
                    {summarizeRawValues(rec)}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => onInspect(rec.sourceIndex, e.currentTarget)}
                    className="no-print mt-2 inline-flex min-h-[32px] cursor-pointer items-center text-[12px] font-medium text-brand underline underline-offset-2"
                  >
                    Inspect record
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      </div>
    </section>
  );
}
