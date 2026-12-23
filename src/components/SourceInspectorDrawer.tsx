import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronRight, Copy, X } from 'lucide-react';
import {
  explainIssue,
  formatActionLabel,
  formatFilingStatusLabel,
  getRelatedFilings,
  getTransformationsForSource,
} from '../data/audit';
import { formatHumanDate, formatInr } from '../data/format';
import type { CompanyDataset } from '../data/types';

interface SourceInspectorDrawerProps {
  dataset: CompanyDataset;
  sourceIndex: number | null;
  onSelectSource: (sourceIndex: number) => void;
  onClose: () => void;
}

export function SourceInspectorDrawer({
  dataset,
  sourceIndex,
  onSelectSource,
  onClose,
}: SourceInspectorDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  const filing =
    sourceIndex !== null
      ? dataset.filings.find((f) => f.sourceIndex === sourceIndex) ?? null
      : null;

  // Reset copy feedback whenever inspected filing changes.
  useEffect(() => {
    setCopied(false);
    setCopyError(false);
  }, [sourceIndex]);

  // Focus panel on open, trap Tab inside, close on Escape, lock background scroll.
  useEffect(() => {
    if (!filing) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey && (active === first || !panelRef.current.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !panelRef.current.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [filing, onClose]);

  if (!filing) return null;

  const rawJson = JSON.stringify(filing.raw, null, 2);
  const related = getRelatedFilings(dataset, filing);
  const relevantIssues = dataset.issues.filter((i) => i.sourceIndices.includes(filing.sourceIndex));
  const transformations = getTransformationsForSource(dataset.transformations, filing.sourceIndex);

  const handleCopyJson = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(rawJson);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopied(true);
      setCopyError(false);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError(true);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-end sm:items-stretch">
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#0F172A]/40 transition-opacity duration-[var(--duration-fast)]"
      />

      {/* Panel: mobile full-height/bottom sheet -> desktop right slide-over */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspector-title"
        className="relative z-10 flex max-h-[92vh] w-full flex-col rounded-t-[10px] border-t border-border-strong bg-surface sm:h-full sm:max-h-none sm:max-w-[var(--drawer-width)] sm:rounded-none sm:border-l sm:border-t-0"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="inspector-title"
                className="font-mono text-[18px] font-semibold text-ink"
              >
                {filing.id ?? `Record #${filing.sourceIndex}`}
              </h2>
              <span className="rounded-[var(--badge-radius)] border border-border-strong bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                {formatFilingStatusLabel(filing.status)}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] text-ink-muted">
              {filing.form ?? 'Unknown form'} · Source record #{filing.sourceIndex}
            </p>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close source record inspector"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--button-radius)] border border-control-border bg-surface text-ink hover:bg-surface-muted"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 text-[13.5px]">
          {/* Dates & Financial Year */}
          <dl className="grid grid-cols-2 gap-4 border-b border-border pb-5">
            <div className="min-w-0">
              <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Filing Date
              </dt>
              <dd className="mt-1 font-medium text-ink">
                {filing.filed.iso ? formatHumanDate(filing.filed.iso) : 'Invalid / missing'}
              </dd>
              <dd className="font-mono text-[11.5px] text-ink-muted">
                Raw: {filing.filed.raw ?? '—'}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Financial Year
              </dt>
              <dd className="mt-1 font-medium text-ink tabular-nums">
                {filing.reportedFy ? `FY ${filing.reportedFy}` : 'Not applicable (event)'}
              </dd>
              {filing.filed.fyWindow && filing.reportedFy !== filing.filed.fyWindow && (
                <dd className="text-[11.5px] text-ink-muted">
                  Filed during FY {filing.filed.fyWindow}
                </dd>
              )}
            </div>
          </dl>

          {/* Original vs Normalised Values */}
          {(filing.form === 'Accounts' ||
            filing.form === 'Incorporation' ||
            filing.form === 'Share allotment' ||
            filing.form === 'Loan registered' ||
            filing.form === 'Loan repaid' ||
            filing.form === 'Annual return' ||
            filing.form === 'Director left' ||
            filing.form === 'Director joined') && (
            <div className="border-b border-border pb-5">
              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Reported vs. Normalised Values
              </h3>

              {filing.form === 'Accounts' && (
                <dl className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-ink-muted">Revenue</dt>
                    <dd className="text-right tabular-nums">
                      <span className="font-semibold text-ink">
                        {formatInr(filing.revenue?.exactRupees ?? filing.revenue?.inr)}
                      </span>
                      <span className="block font-mono text-[11px] text-ink-muted">
                        Original: {String(filing.revenue?.rawValue ?? '—')} {filing.revenue?.rawUnit ?? '(no unit)'}
                      </span>
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-ink-muted">Profit / Loss</dt>
                    <dd className="text-right tabular-nums">
                      <span className="font-semibold text-ink">
                        {formatInr(filing.profit?.exactRupees ?? filing.profit?.inr)}
                      </span>
                      <span className="block font-mono text-[11px] text-ink-muted">
                        Original: {String(filing.profit?.rawValue ?? '—')} {filing.profit?.rawUnit ?? '(no unit)'}
                      </span>
                    </dd>
                  </div>
                  {filing.note && (
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <dt className="text-ink-muted">Filing note</dt>
                      <dd className="text-ink">{filing.note}</dd>
                    </div>
                  )}
                </dl>
              )}

              {filing.form === 'Incorporation' && (
                <dl className="mt-3 space-y-2">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Initial capital</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {formatInr(filing.capital?.exactRupees ?? filing.capital?.inr)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Founding directors</dt>
                    <dd className="text-right text-ink [overflow-wrap:anywhere]">
                      {filing.directors?.join(', ') || '—'}
                    </dd>
                  </div>
                </dl>
              )}

              {filing.form === 'Annual return' && (
                <dl className="mt-3">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Shareholders recorded</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {filing.shareholders ?? '—'}
                    </dd>
                  </div>
                </dl>
              )}

              {filing.form === 'Share allotment' && (
                <dl className="mt-3 space-y-2">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Shares allotted</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {filing.shares !== null
                        ? new Intl.NumberFormat('en-IN').format(filing.shares)
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Amount raised</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {formatInr(filing.raised?.exactRupees ?? filing.raised?.inr)}
                    </dd>
                  </div>
                </dl>
              )}

              {(filing.form === 'Loan registered' || filing.form === 'Loan repaid') && (
                <dl className="mt-3 space-y-2">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Lender</dt>
                    <dd className="text-right text-ink [overflow-wrap:anywhere]">
                      {filing.lender ?? '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Recorded amount</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {formatInr(filing.loanAmount?.exactRupees ?? filing.loanAmount?.inr)}
                    </dd>
                  </div>
                </dl>
              )}

              {(filing.form === 'Director left' || filing.form === 'Director joined') && (
                <dl className="mt-3">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Director name</dt>
                    <dd className="text-right font-medium text-ink [overflow-wrap:anywhere]">
                      {filing.personName ?? '—'}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          )}

          {/* Data-handling notes */}
          {relevantIssues.length > 0 && (
            <div className="border-b border-border pb-5">
              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Data Handling Explanation
              </h3>
              <ul className="mt-3 space-y-3">
                {relevantIssues.map((issue) => {
                  const exp = explainIssue(issue, dataset.thresholds);
                  return (
                    <li
                      key={issue.id}
                      className={`border-l-2 pl-3 text-[13px] leading-relaxed ${
                        issue.category === 'unverified'
                          ? 'border-warning-icon'
                          : issue.category === 'confirmed_error'
                            ? 'border-issue-fg'
                            : 'border-brand'
                      }`}
                    >
                      <p className="font-semibold text-ink">{issue.title}</p>
                      <p className="mt-0.5 text-ink-body">{exp.howHandled}</p>
                      <p className="mt-0.5 text-[12px] text-ink-muted">{exp.whatRemainsUncertain}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Transformations applied to this specific source index */}
          {transformations.length > 0 && (
            <div className="border-b border-border pb-5">
              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Transformations Applied
              </h3>
              <ul className="mt-2.5 space-y-2 text-[12.5px]">
                {transformations.map((tx, idx) => (
                  <li key={`${tx.action}-${tx.field}-${idx}`}>
                    <span className="font-medium text-ink">{formatActionLabel(tx.action)}</span>{' '}
                    <span className="font-mono text-[11px] text-ink-muted">({tx.field})</span>:{' '}
                    <span className="font-mono text-[11.5px] text-ink-body [overflow-wrap:anywhere]">
                      {tx.before} → {tx.after}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Related filings (explicitly confirmed vs inferred) */}
          {related.length > 0 && (
            <div className="border-b border-border pb-5">
              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Related Filings
              </h3>
              <ul className="mt-3 space-y-2.5">
                {related.map((link) => (
                  <li
                    key={`${link.filing.sourceIndex}-${link.relationLabel}`}
                    className="border border-border bg-canvas/70 px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectSource(link.filing.sourceIndex)}
                        className="inline-flex cursor-pointer items-center gap-1 font-mono text-[12.5px] font-semibold text-brand underline underline-offset-2 hover:text-ink"
                      >
                        <span>{link.filing.id ?? `#${link.filing.sourceIndex}`}</span>
                        <span className="font-sans font-normal text-ink-muted">
                          (record #{link.filing.sourceIndex})
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <span
                        className={`rounded-[var(--badge-radius)] border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] ${
                          link.confidence === 'confirmed'
                            ? 'border-info-fg/30 bg-info-bg text-info-fg'
                            : 'border-warning-icon/40 bg-warning-bg text-warning-fg'
                        }`}
                      >
                        {link.confidence === 'confirmed' ? 'Confirmed link' : 'Inferred link'}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] font-medium text-ink">{link.relationLabel}</p>
                    <p className="mt-0.5 text-[12px] text-ink-muted">{link.explanation}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Expandable verbatim JSON + Copy JSON */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Source Record
              </span>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[var(--button-radius)] border border-control-border bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-surface-muted"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-profit" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                    <span>Copy JSON</span>
                  </>
                )}
              </button>
            </div>
            {copyError && (
              <p className="mt-1.5 text-[12px] text-loss" role="alert">
                Clipboard copy unavailable in this browser. Expand and copy manually below.
              </p>
            )}

            <details className="group mt-2.5 border border-border bg-canvas">
              <summary className="flex min-h-[42px] cursor-pointer list-none items-center gap-2 px-3 text-[13px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  className="h-4 w-4 text-ink-muted transition-transform duration-150 group-open:rotate-90"
                  aria-hidden="true"
                />
                <span>View original JSON</span>
              </summary>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all border-t border-border bg-surface p-3 font-mono text-[11.5px] leading-relaxed text-ink-body">
                {rawJson}
              </pre>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
