import { AlertTriangle, History, MinusCircle } from 'lucide-react';
import { formatInr, formatPct } from '../data/format';
import type { FinancialYearSummary } from '../data/types';

interface FinancialTableProps {
  years: FinancialYearSummary[];
  latestFy: string | null;
  activeFy: string | null;
  pinnedFy: string | null;
  onHoverFy: (fy: string | null) => void;
  onTogglePinFy: (fy: string) => void;
  onInspect: (sourceIndex: number, triggerEl?: HTMLElement | null) => void;
}

function renderStatusNote(
  year: FinancialYearSummary,
  isLatest: boolean,
  onInspect: (sourceIndex: number, triggerEl?: HTMLElement | null) => void,
) {
  const filingId = year.activeAccount?.id;
  const sourceIdx = year.activeAccount?.sourceIndex;

  const idButton =
    filingId && sourceIdx !== undefined ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInspect(sourceIdx, e.currentTarget);
        }}
        aria-label={`Inspect filing ${filingId}`}
        className="cursor-pointer font-mono text-[11.5px] font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink hover:decoration-ink print:no-underline print:text-ink-muted"
      >
        {filingId}
      </button>
    ) : null;

  if (!year.hasAccounts) {
    return (
      <span className="inline-flex items-center gap-1.5 text-ink-muted">
        <MinusCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Not in dataset</span>
      </span>
    );
  }

  if (year.isFlagged) {
    return (
      <span className="inline-flex items-center gap-1.5 text-warning-fg">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning-icon" aria-hidden="true" />
        <span className="font-medium">Flagged</span>
        {idButton}
      </span>
    );
  }

  if (year.isRevised) {
    return (
      <span className="inline-flex items-center gap-1.5 text-info-fg">
        <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="font-medium">Revised</span>
        {idButton}
      </span>
    );
  }

  if (isLatest) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="font-medium text-brand">Latest</span>
        {idButton}
      </span>
    );
  }

  return idButton ?? <span className="font-mono text-[12px] text-ink-muted">Recorded</span>;
}

export function FinancialTable({
  years,
  latestFy,
  activeFy,
  pinnedFy,
  onHoverFy,
  onTogglePinFy,
  onInspect,
}: FinancialTableProps) {
  if (years.length === 0) return null;

  return (
    <div className="print-avoid-break">
      {/* Desktop & Tablet 5-column table */}
      <div className="hidden overflow-x-auto border-t border-b border-border-strong bg-surface sm:block">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <caption className="sr-only">
            Year-wise revenue, profit or loss, profit margin, and filing note in INR
          </caption>
          <thead>
            <tr className="border-b border-border bg-canvas text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-muted print:bg-white">
              <th scope="col" className="py-3 pl-4 pr-3 print:py-1">FY</th>
              <th scope="col" className="px-3 py-3 text-right print:py-1">Revenue (INR)</th>
              <th scope="col" className="px-3 py-3 text-right print:py-1">Profit / Loss (INR)</th>
              <th scope="col" className="px-3 py-3 text-right print:py-1">Margin</th>
              <th scope="col" className="py-3 pl-4 pr-4 print:py-1">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border" onMouseLeave={() => onHoverFy(null)}>
            {years.map((year) => {
              const isLatest = year.financialYear === latestFy;
              const isActive = activeFy === year.financialYear;
              const isPinned = pinnedFy === year.financialYear;

              return (
                <tr
                  key={year.financialYear}
                  tabIndex={0}
                  aria-selected={isPinned}
                  onMouseEnter={() => onHoverFy(year.financialYear)}
                  onFocus={() => onHoverFy(year.financialYear)}
                  onBlur={() => onHoverFy(null)}
                  onClick={() => onTogglePinFy(year.financialYear)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onTogglePinFy(year.financialYear);
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-[var(--duration-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${
                    isActive
                      ? year.isFlagged
                        ? 'bg-warning-bg/60 shadow-[inset_3px_0_0_#B45309]'
                        : 'bg-surface-muted shadow-[inset_3px_0_0_#1B365D]'
                      : !year.hasAccounts
                        ? 'bg-canvas/50'
                        : year.isFlagged
                          ? 'bg-warning-bg/25'
                          : isLatest
                            ? 'bg-surface'
                            : 'hover:bg-surface-muted/70'
                  }`}
                >
                  <th
                    scope="row"
                    className={`whitespace-nowrap py-3 pl-4 pr-3 text-left tabular-nums print:py-1 print:text-[12.5px] ${
                      isLatest ? 'font-semibold text-ink' : 'font-medium text-ink-body'
                    }`}
                  >
                    {year.financialYear}
                  </th>
                  <td
                    className={`px-3 py-3 text-right tabular-nums [overflow-wrap:anywhere] print:py-1 print:text-[12.5px] ${
                      isLatest ? 'font-semibold text-ink' : 'text-ink-body'
                    }`}
                  >
                    {year.hasAccounts ? formatInr(year.revenueExactRupees ?? year.revenueInr) : '—'}
                  </td>
                  <td
                    className={`px-3 py-3 text-right tabular-nums [overflow-wrap:anywhere] print:py-1 print:text-[12.5px] ${
                      !year.hasAccounts
                        ? 'text-ink-muted'
                        : year.isLoss
                          ? 'font-medium text-loss'
                          : year.profitInr !== null && year.profitInr > 0
                            ? 'font-medium text-profit'
                            : 'text-ink-body'
                    }`}
                  >
                    {year.hasAccounts ? formatInr(year.profitExactRupees ?? year.profitInr) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-ink-muted print:py-1 print:text-[12.5px]">
                    {formatPct(year.profitMarginPct)}
                  </td>
                  <td className="whitespace-nowrap py-3 pl-4 pr-4 text-[12.5px] print:py-1 print:text-[12px]">
                    {renderStatusNote(year, isLatest, onInspect)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked hairline list (zero horizontal scroll, zero truncated rupees) */}
      <ul
        className="divide-y divide-border border-t border-b border-border-strong bg-surface sm:hidden"
        aria-label="Year-wise financial summary"
      >
        {years.map((year) => {
          const isLatest = year.financialYear === latestFy;
          const isActive = activeFy === year.financialYear;
          const isPinned = pinnedFy === year.financialYear;

          return (
            <li
              key={year.financialYear}
              className={`px-3.5 py-3 transition-colors duration-[var(--duration-fast)] ${
                isActive
                  ? year.isFlagged
                    ? 'bg-warning-bg/60 shadow-[inset_3px_0_0_#B45309]'
                    : 'bg-surface-muted shadow-[inset_3px_0_0_#1B365D]'
                  : !year.hasAccounts
                    ? 'bg-canvas/60'
                    : year.isFlagged
                      ? 'bg-warning-bg/25'
                      : 'bg-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-pressed={isPinned}
                  onClick={() => onTogglePinFy(year.financialYear)}
                  className={`cursor-pointer text-left text-[14px] tabular-nums ${
                    isLatest ? 'font-semibold text-ink' : 'font-medium text-ink-body'
                  }`}
                >
                  FY {year.financialYear}
                </button>
                <span className="text-[12px]">{renderStatusNote(year, isLatest, onInspect)}</span>
              </div>

              {year.hasAccounts && (
                <button
                  type="button"
                  aria-pressed={isPinned}
                  onClick={() => onTogglePinFy(year.financialYear)}
                  className="mt-2 grid w-full cursor-pointer grid-cols-2 gap-x-3 gap-y-1 text-left text-[13px]"
                >
                  <div className="min-w-0">
                    <span className="block text-[11px] text-ink-muted">Revenue</span>
                    <span className="font-medium text-ink tabular-nums [overflow-wrap:anywhere]">
                      {formatInr(year.revenueExactRupees ?? year.revenueInr)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[11px] text-ink-muted">
                      {year.isLoss ? 'Loss' : 'Profit'}
                    </span>
                    <span
                      className={`font-medium tabular-nums [overflow-wrap:anywhere] ${
                        year.isLoss
                          ? 'text-loss'
                          : year.profitInr !== null && year.profitInr > 0
                            ? 'text-profit'
                            : 'text-ink-body'
                      }`}
                    >
                      {formatInr(year.profitExactRupees ?? year.profitInr)}
                    </span>
                  </div>
                  <div className="col-span-2 text-[12px] text-ink-muted tabular-nums">
                    Margin: {formatPct(year.profitMarginPct)}
                  </div>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
