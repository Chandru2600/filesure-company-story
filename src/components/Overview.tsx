import { AlertTriangle } from 'lucide-react';
import { formatHumanDate, formatInr, formatPct } from '../data/format';
import type { CompanyDataset, DataIssue } from '../data/types';

interface OverviewProps {
  dataset: CompanyDataset;
}

function summarizeWarning(issue: DataIssue): string {
  if (issue.code === 'possible_unit_mismatch') {
    const fy = typeof issue.details?.financialYear === 'string' ? `FY ${issue.details.financialYear}` : null;
    return fy ? `${fy} — possible unit mismatch` : 'Possible unit mismatch';
  }
  if (issue.code === 'unverified_loan_chronology') {
    return 'Loan repayment dated before registration (unverified)';
  }
  if (issue.code === 'large_magnitude') {
    return 'Extremely large figure preserved as exact text';
  }
  return issue.title;
}

export function Overview({ dataset }: OverviewProps) {
  const incorporation = dataset.chronologicalFilings.find(
    (f) => f.status !== 'invalid' && f.status !== 'duplicate_merged' && f.form === 'Incorporation',
  );
  const latest = dataset.latestReportedYear;
  const unverifiedWarnings = dataset.issues.filter((i) => i.category === 'unverified');
  const affectedFilingCount = new Set(unverifiedWarnings.flatMap((i) => i.filingIds)).size;

  const metaParts: string[] = [];
  if (incorporation?.filed.iso) {
    metaParts.push(`Incorporated ${formatHumanDate(incorporation.filed.iso)}`);
  }
  if (incorporation?.capital?.exactRupees) {
    metaParts.push(`Initial capital ${formatInr(incorporation.capital.exactRupees)}`);
  }
  if (dataset.coverage.latestFiledIso) {
    metaParts.push(`Filings through ${formatHumanDate(dataset.coverage.latestFiledIso)}`);
  }

  return (
    <section
      id="overview"
      aria-labelledby="company-heading"
      className="scroll-mt-14 pt-8 pb-7 sm:pt-12 sm:pb-9 lg:pt-14 print:pt-5 print:pb-5"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
        Company Brief
      </p>

      <h1
        id="company-heading"
        className="mt-2 font-serif text-[clamp(1.75rem,3.6vw,2.5rem)] font-semibold leading-[1.14] tracking-[-0.02em] text-ink [overflow-wrap:anywhere]"
      >
        {dataset.company ?? 'Unnamed Company'}
      </h1>

      {metaParts.length > 0 && (
        <p className="mt-3 text-[14px] leading-relaxed text-ink-muted text-pretty sm:text-[15px]">
          {metaParts.map((part, idx) => (
            <span key={part}>
              {idx > 0 && <span aria-hidden="true"> · </span>}
              <span className="sm:whitespace-nowrap [overflow-wrap:anywhere]">{part}</span>
            </span>
          ))}
        </p>
      )}

      {unverifiedWarnings.length > 0 && (
        <div
          role="note"
          className="mt-5 flex items-start gap-2.5 border-l-2 border-warning-icon pl-3.5 py-0.5 text-[13.5px] leading-snug text-warning-fg"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-icon" aria-hidden="true" />
          <p className="min-w-0">
            <span className="font-medium">
              {unverifiedWarnings.length} verification {unverifiedWarnings.length === 1 ? 'concern' : 'concerns'}
              {affectedFilingCount > 0 ? ` (${affectedFilingCount} ${affectedFilingCount === 1 ? 'filing' : 'filings'})` : ''}:
            </span>{' '}
            <span>{unverifiedWarnings.map(summarizeWarning).join(' · ')}.</span>
          </p>
        </div>
      )}

      {/* Latest Reported Financial Year Strip (open hairline layout, no boxed cards) */}
      <div className="mt-8 sm:mt-10 print:mt-6 print:break-inside-avoid">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-3">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Latest Reported Financial Year
            </h2>
            {latest && (
              <span className="text-[14px] font-semibold text-brand tabular-nums">
                FY {latest.financialYear}
              </span>
            )}
          </div>
          {latest?.isRevised && (
            <span className="rounded-[var(--badge-radius)] border border-info-fg/30 bg-info-bg px-2 py-0.5 text-[11px] font-medium text-info-fg">
              Revised filing
            </span>
          )}
          {latest?.isFlagged && (
            <span className="inline-flex items-center gap-1 rounded-[var(--badge-radius)] border border-warning-icon/40 bg-warning-bg px-2 py-0.5 text-[11px] font-medium text-warning-fg">
              <AlertTriangle className="h-3 w-3 text-warning-icon" aria-hidden="true" />
              Flagged for verification
            </span>
          )}
        </div>

        {latest ? (
          <dl className="grid grid-cols-2 border-t border-t-border-strong border-b border-b-border sm:grid-cols-2 lg:grid-cols-4">
            <div className="col-span-2 min-w-0 border-b border-border py-4 sm:col-span-1 sm:border-r sm:pr-6 lg:border-b-0">
              <dt className="text-[12px] font-medium text-ink-muted">Revenue</dt>
              <dd className="mt-1.5 text-[clamp(1.5rem,2.4vw,1.875rem)] font-semibold leading-tight tracking-[-0.02em] text-ink tabular-nums [overflow-wrap:anywhere]">
                {formatInr(latest.revenueExactRupees ?? latest.revenueInr)}
              </dd>
            </div>

            <div className="col-span-2 min-w-0 border-b border-border py-4 sm:col-span-1 sm:pl-6 lg:border-r lg:border-b-0 lg:pr-6">
              <dt className="text-[12px] font-medium text-ink-muted">
                {latest.isLoss ? 'Loss' : 'Profit'}
              </dt>
              <dd
                className={`mt-1.5 text-[clamp(1.5rem,2.4vw,1.875rem)] font-semibold leading-tight tracking-[-0.02em] tabular-nums [overflow-wrap:anywhere] ${
                  latest.isLoss
                    ? 'text-loss'
                    : latest.profitInr !== null && latest.profitInr > 0
                      ? 'text-profit'
                      : 'text-ink'
                }`}
              >
                {formatInr(latest.profitExactRupees ?? latest.profitInr)}
              </dd>
            </div>

            <div className="min-w-0 border-r border-border py-4 pr-4 sm:pr-6 lg:pl-6">
              <dt className="text-[12px] font-medium text-ink-muted">Profit margin</dt>
              <dd className="mt-1.5 text-[clamp(1.25rem,1.9vw,1.625rem)] font-semibold leading-tight tracking-[-0.015em] text-ink tabular-nums">
                {formatPct(latest.profitMarginPct)}
              </dd>
            </div>

            <div className="min-w-0 py-4 pl-4 sm:pl-6">
              <dt className="text-[12px] font-medium text-ink-muted">Filing date</dt>
              <dd className="mt-1.5 text-[clamp(1.125rem,1.6vw,1.375rem)] font-medium leading-tight text-ink">
                {formatHumanDate(latest.activeAccount?.filed.iso, 'short')}
              </dd>
            </div>
          </dl>
        ) : (
          <div className="border-t border-t-border-strong border-b border-b-border py-5 text-[14px] text-ink-muted">
            No annual Accounts filings are present in this dataset yet.
          </div>
        )}

        <p className="mt-3.5 text-[13px] leading-relaxed text-ink-muted text-pretty">
          {dataset.coverage.totalSpanYears > 0 && (
            <>
              Covers <span className="tabular-nums">{dataset.coverage.totalSpanYears}</span> financial years (
              <span className="tabular-nums">{dataset.coverage.accountsYearsCount}</span> with Accounts,{' '}
              <span className="tabular-nums">{dataset.coverage.annualReturnYearsCount}</span> with Annual returns).
            </>
          )}
          {dataset.disclaimer && (
            <>
              {dataset.coverage.totalSpanYears > 0 ? ' ' : ''}
              Source note: “{dataset.disclaimer}”
            </>
          )}
        </p>
      </div>
    </section>
  );
}
