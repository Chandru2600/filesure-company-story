import { useState } from 'react';
import { AlertTriangle, History, X } from 'lucide-react';
import { formatFactor, formatHumanDate, formatInr, formatPct } from '../data/format';
import type { CompanyDataset, FinancialYearSummary } from '../data/types';
import { FinancialBarChart } from './FinancialBarChart';
import { FinancialTable } from './FinancialTable';

interface FinancialsSectionProps {
  dataset: CompanyDataset;
  onInspect: (sourceIndex: number, triggerEl?: HTMLElement | null) => void;
}

function buildReadoutContext(row: FinancialYearSummary, isLatest: boolean): string | null {
  if (!row.hasAccounts) {
    const dirEvents = row.eventsFiledInWindow.filter(
      (e) => e.form === 'Director left' || e.form === 'Director joined',
    ).length;
    return dirEvents > 0
      ? `No Accounts filing in this dataset; ${dirEvents} director filing${dirEvents === 1 ? '' : 's'} recorded during this year.`
      : 'No Accounts filing in this dataset.';
  }

  const notes: string[] = [];
  if (row.activeAccount?.unit) {
    notes.push(`Reported in ${row.activeAccount.unit}`);
  }
  if (row.activeAccount?.filed.iso) {
    notes.push(`filed ${formatHumanDate(row.activeAccount.filed.iso, 'short')}`);
  }
  if (row.isRevised && row.revisionDelta?.previousFilingId) {
    const revDelta =
      row.revisionDelta.revenueDiffInr !== null
        ? `${row.revisionDelta.revenueDiffInr >= 0 ? '+' : ''}${formatInr(row.revisionDelta.revenueDiffInr)} rev`
        : null;
    const profDelta =
      row.revisionDelta.profitDiffInr !== null
        ? `${row.revisionDelta.profitDiffInr >= 0 ? '+' : ''}${formatInr(row.revisionDelta.profitDiffInr)} profit`
        : null;
    const deltaStr = [revDelta, profDelta].filter(Boolean).join(', ');
    notes.push(`revised — supersedes ${row.revisionDelta.previousFilingId}${deltaStr ? ` (${deltaStr})` : ''}`);
  }
  if (row.isFlagged) {
    const parts: string[] = ['possible unit mismatch (unverified)'];
    if (row.vsPrevious?.revenueDropFactor) {
      parts.push(`revenue ${formatFactor(row.vsPrevious.revenueDropFactor)} lower vs FY ${row.vsPrevious.previousFy}`);
    }
    if (row.vsNext?.revenueRiseFactor) {
      parts.push(`next year ${formatFactor(row.vsNext.revenueRiseFactor)} higher`);
    }
    notes.push(parts.join('; '));
  } else if (isLatest) {
    notes.push('latest reported year');
  }
  return notes.join(' · ');
}

export function FinancialsSection({ dataset, onInspect }: FinancialsSectionProps) {
  const [hoveredFy, setHoveredFy] = useState<string | null>(null);
  const [pinnedFy, setPinnedFy] = useState<string | null>(null);

  const latestFy = dataset.latestReportedYear?.financialYear ?? null;
  const activeFy = hoveredFy ?? pinnedFy;
  const readoutRow =
    dataset.years.find((y) => y.financialYear === (activeFy ?? latestFy)) ?? dataset.years[0] ?? null;

  const handleTogglePin = (fy: string) => {
    setPinnedFy((prev) => (prev === fy ? null : fy));
  };

  if (dataset.years.length === 0) {
    return (
      <section
        id="financials"
        aria-labelledby="financials-heading"
        className="scroll-mt-14 border-t border-border py-9 sm:py-12"
      >
        <h2
          id="financials-heading"
          className="font-serif text-[21px] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[24px]"
        >
          Financial Performance
        </h2>
        <p className="mt-3 text-[14.5px] text-ink-muted">
          No financial years are present in this dataset.
        </p>
      </section>
    );
  }

  return (
    <section
      id="financials"
      aria-labelledby="financials-heading"
      className="scroll-mt-14 border-t border-border py-9 sm:py-12 print:break-before-page print:border-t-0 print:py-0"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div>
          <h2
            id="financials-heading"
            className="font-serif text-[21px] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[24px]"
          >
            Financial Performance
          </h2>
          <p className="mt-1 text-[13.5px] text-ink-muted">
            Linear INR scales.{' '}
            <span className="print:hidden">Hover, tap, or focus any year to inspect exact reported figures.</span>
            <span className="hidden print:inline">Missing years stay blank; revised (R) and flagged (!) years are marked.</span>
          </p>
        </div>

        {/* Quiet legend — never color-only */}
        <ul
          aria-label="Chart legend"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-ink-muted"
        >
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[1px] bg-brand" />
            <span>Latest FY</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[1px] bg-profit" />
            <span>Profit</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[1px] bg-loss" />
            <span>Loss</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <History className="h-3 w-3 text-info-fg" aria-hidden="true" />
            <span>Revised (R)</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3 w-3 text-warning-icon" aria-hidden="true" />
            <span>Flagged (!)</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-ink-muted">No data</span>
            <span className="sr-only">missing Accounts filing</span>
          </li>
        </ul>
      </div>

      {/* Anchored exact-figure readout strip (no clipping on mobile, zero layout jump) */}
      {readoutRow && (
        <div
          aria-live="polite"
          className={`no-print mt-5 flex min-h-[60px] flex-nowrap items-start justify-between gap-4 border-l-2 px-3.5 py-2.5 text-[13px] transition-colors duration-[var(--duration-fast)] ${
            readoutRow.isFlagged
              ? 'border-warning-icon bg-warning-bg/50'
              : 'border-brand bg-surface'
          }`}
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="font-semibold text-ink tabular-nums">
              FY {readoutRow.financialYear}
            </span>
            {readoutRow.activeAccount?.id && (
              <button
                type="button"
                onClick={(e) => onInspect(readoutRow.activeAccount!.sourceIndex, e.currentTarget)}
                aria-label={`Inspect filing ${readoutRow.activeAccount.id}`}
                className="cursor-pointer font-mono text-[12px] font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink"
              >
                {readoutRow.activeAccount.id}
              </button>
            )}
            {readoutRow.hasAccounts && (
              <>
                <span className="text-ink-body tabular-nums">
                  Rev <strong className="font-semibold text-ink">{formatInr(readoutRow.revenueExactRupees ?? readoutRow.revenueInr)}</strong>
                </span>
                <span className="text-ink-body tabular-nums">
                  {readoutRow.isLoss ? 'Loss' : 'Profit'}{' '}
                  <strong className={`font-semibold ${readoutRow.isLoss ? 'text-loss' : readoutRow.profitInr !== null && readoutRow.profitInr > 0 ? 'text-profit' : 'text-ink'}`}>
                    {readoutRow.isLoss
                      ? formatInr(
                          readoutRow.profitExactRupees
                            ? readoutRow.profitExactRupees.replace(/^[+-]/, '')
                            : readoutRow.profitInr !== null
                              ? Math.abs(readoutRow.profitInr)
                              : null,
                        )
                      : formatInr(readoutRow.profitExactRupees ?? readoutRow.profitInr)}
                  </strong>
                </span>
                <span className="text-ink-muted tabular-nums">
                  Margin {formatPct(readoutRow.profitMarginPct)}
                </span>
              </>
            )}
            <p className="w-full text-[12px] text-ink-muted">
              {buildReadoutContext(readoutRow, readoutRow.financialYear === latestFy)}
            </p>
          </div>

          {pinnedFy && (
            <button
              type="button"
              onClick={() => setPinnedFy(null)}
              className="inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border border-control-border bg-surface px-2.5 text-[11.5px] font-medium text-ink hover:bg-surface-muted"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      )}

      {/* Two separate linear SVG charts with identical FY slot alignment */}
      <div className="mt-6 space-y-7 print:mt-2 print:space-y-2">
        <FinancialBarChart
          title="Annual Revenue (INR)"
          subtitle="Linear scale from ₹0"
          mode="revenue"
          years={dataset.years}
          latestFy={latestFy}
          activeFy={activeFy}
          pinnedFy={pinnedFy}
          onHoverFy={setHoveredFy}
          onTogglePinFy={handleTogglePin}
        />

        <FinancialBarChart
          title="Annual Profit / Loss (INR)"
          subtitle="Losses below ₹0"
          mode="profit"
          years={dataset.years}
          latestFy={latestFy}
          activeFy={activeFy}
          pinnedFy={pinnedFy}
          onHoverFy={setHoveredFy}
          onTogglePinFy={handleTogglePin}
        />
      </div>

      {/* Simplified 5-column table directly below */}
      <div className="mt-8 print:mt-2.5">
        <FinancialTable
          years={dataset.years}
          latestFy={latestFy}
          activeFy={activeFy}
          pinnedFy={pinnedFy}
          onHoverFy={setHoveredFy}
          onTogglePinFy={handleTogglePin}
          onInspect={onInspect}
        />
        <p className="mt-2.5 text-[12px] leading-relaxed text-ink-muted print:mt-1.5 print:text-[10.5px] print:leading-snug">
          All figures shown as reported in INR. Blank years have no Accounts filing in this
          dataset; revised years show the latest filing and flagged figures remain unaltered.
        </p>
      </div>
    </section>
  );
}
