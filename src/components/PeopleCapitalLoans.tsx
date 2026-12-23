import { AlertTriangle } from 'lucide-react';
import { formatHumanDate, formatInr } from '../data/format';
import type { CompanyDataset } from '../data/types';

interface PeopleCapitalLoansProps {
  dataset: CompanyDataset;
  onInspect: (sourceIndex: number, triggerEl?: HTMLElement | null) => void;
}

export function PeopleCapitalLoans({ dataset, onInspect }: PeopleCapitalLoansProps) {
  const incorporation = dataset.chronologicalFilings.find(
    (f) => f.status !== 'invalid' && f.status !== 'duplicate_merged' && f.form === 'Incorporation',
  );

  const unverifiedLoanIssues = dataset.issues.filter((i) => i.code === 'unverified_loan_chronology');

  return (
    <section
      id="people-loans"
      aria-labelledby="people-loans-heading"
      className="scroll-mt-14 border-t border-border py-9 sm:py-12 print:break-before-page print:break-inside-avoid print:border-t-0 print:py-0"
    >
      <h2
        id="people-loans-heading"
        className="font-serif text-[21px] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[24px]"
      >
        Directors, Capital &amp; Loans
      </h2>
      <p className="mt-1 text-[13.5px] text-ink-muted">
        Facts recorded in the available filings. Current status outside this dataset is not assumed.
      </p>

      <div className="mt-6 divide-y divide-border border-t border-b border-border-strong print:mt-2">
        {/* 1. Directors */}
        <div className="py-5 md:grid md:grid-cols-[200px_1fr] md:gap-8 md:py-6 print:grid print:grid-cols-[150px_1fr] print:gap-5 print:py-1.5">
          <h3 className="mb-3 font-sans text-[13px] font-semibold uppercase tracking-[0.06em] text-ink-muted md:mb-0">
            Directors
          </h3>

          <div className="min-w-0 space-y-4 print:space-y-2">
            {dataset.directors.events.length === 0 ? (
              <p className="text-[14px] text-ink-muted">No director filings present in this dataset.</p>
            ) : (
              <>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-[12px] font-medium text-ink-muted">
                      Latest recorded directors
                    </dt>
                    <dd className="mt-1 text-[14.5px] font-medium text-ink [overflow-wrap:anywhere]">
                      {dataset.directors.latestRecorded.length > 0
                        ? dataset.directors.latestRecorded.join(', ')
                        : 'None recorded'}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[12px] font-medium text-ink-muted">
                      Former directors recorded
                    </dt>
                    <dd className="mt-1 text-[14.5px] text-ink-body [overflow-wrap:anywhere]">
                      {dataset.directors.formerRecorded.length > 0
                        ? dataset.directors.formerRecorded.join(', ')
                        : 'None recorded'}
                    </dd>
                  </div>
                </dl>

                <ul className="space-y-1.5 border-t border-border pt-3 text-[13px] text-ink-body print:space-y-0.5 print:pt-2 print:text-[12px]">
                  {dataset.directors.events.map((ev, idx) => (
                    <li
                      key={`${ev.sourceIndex}-${ev.name}-${idx}`}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <strong className="font-medium text-ink">{ev.name}</strong>{' '}
                        <span className="text-ink-muted">
                          — {ev.form === 'Incorporation' ? 'named at incorporation' : ev.form.toLowerCase()}
                        </span>
                      </span>
                      <span className="shrink-0 text-[12px] text-ink-muted tabular-nums">
                        {formatHumanDate(ev.filedIso, 'short')}
                        {ev.filingId && (
                          <button
                            type="button"
                            onClick={(e) => onInspect(ev.sourceIndex, e.currentTarget)}
                            aria-label={`Inspect filing ${ev.filingId}`}
                            className="ml-2 cursor-pointer font-mono text-[11.5px] font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink print:no-underline print:text-ink-muted"
                          >
                            {ev.filingId}
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="text-[12px] text-ink-muted">
                  No director IDs (DINs) are included in the source file; this reflects only the
                  filings present through {formatHumanDate(dataset.coverage.latestFiledIso)}.
                </p>
              </>
            )}
          </div>
        </div>

        {/* 2. Shareholders */}
        <div className="py-5 md:grid md:grid-cols-[200px_1fr] md:gap-8 md:py-6 print:grid print:grid-cols-[150px_1fr] print:gap-5 print:py-1.5">
          <h3 className="mb-3 font-sans text-[13px] font-semibold uppercase tracking-[0.06em] text-ink-muted md:mb-0">
            Shareholders
          </h3>

          <div className="min-w-0">
            {dataset.shareholderSnapshots.length === 0 ? (
              <p className="text-[14px] text-ink-muted">
                No Annual return shareholder counts are present in this dataset.
              </p>
            ) : (
              <>
                <ul className="flex flex-wrap gap-x-8 gap-y-3">
                  {dataset.shareholderSnapshots.map((snap) => (
                    <li key={snap.sourceIndex} className="min-w-0">
                      <span className="block text-[12px] text-ink-muted tabular-nums">
                        FY {snap.financialYear}
                      </span>
                      <span className="mt-0.5 block text-[18px] font-semibold text-ink tabular-nums">
                        {snap.count}
                        <span className="ml-1.5 text-[12.5px] font-normal text-ink-muted">
                          shareholder{snap.count === 1 ? '' : 's'}
                        </span>
                      </span>
                      {snap.filingId && (
                        <button
                          type="button"
                          onClick={(e) => onInspect(snap.sourceIndex, e.currentTarget)}
                          aria-label={`Inspect filing ${snap.filingId}`}
                          className="cursor-pointer font-mono text-[11.5px] font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink print:no-underline print:text-ink-muted"
                        >
                          {snap.filingId}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[12px] text-ink-muted print:mt-1.5 print:text-[11px]">
                  Shown only for years with an Annual return in this dataset. Individual
                  shareholder names and ownership percentages are not provided.
                </p>
              </>
            )}
          </div>
        </div>

        {/* 3. Initial capital & share allotments */}
        <div className="py-5 md:grid md:grid-cols-[200px_1fr] md:gap-8 md:py-6 print:grid print:grid-cols-[150px_1fr] print:gap-5 print:py-1.5">
          <h3 className="mb-3 font-sans text-[13px] font-semibold uppercase tracking-[0.06em] text-ink-muted md:mb-0">
            Capital &amp; Shares
          </h3>

          <div className="min-w-0 space-y-3 print:space-y-1.5">
            {incorporation?.capital?.exactRupees && (
              <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-ink">
                    Initial capital:{' '}
                    <span className="font-semibold tabular-nums [overflow-wrap:anywhere]">
                      {formatInr(incorporation.capital.exactRupees)}
                    </span>
                  </p>
                  <p className="text-[12.5px] text-ink-muted">
                    Source does not specify authorised vs. paid-up capital or initial share count.
                  </p>
                </div>
                <span className="shrink-0 text-[12px] text-ink-muted tabular-nums">
                  {formatHumanDate(incorporation.filed.iso, 'short')}
                  {incorporation.id && (
                    <button
                      type="button"
                      onClick={(e) => onInspect(incorporation.sourceIndex, e.currentTarget)}
                      aria-label={`Inspect filing ${incorporation.id}`}
                      className="ml-2 cursor-pointer font-mono text-[11.5px] font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink print:no-underline print:text-ink-muted"
                    >
                      {incorporation.id}
                    </button>
                  )}
                </span>
              </div>
            )}

            {dataset.shareEvents.length === 0 ? (
              !incorporation?.capital?.exactRupees && (
                <p className="text-[14px] text-ink-muted">No share allotment filings present.</p>
              )
            ) : (
              dataset.shareEvents.map((ev) => {
                const implied =
                  ev.shares !== null &&
                  ev.shares > 0 &&
                  ev.raised?.inr !== null &&
                  ev.raised?.inr !== undefined
                    ? ev.raised.inr / ev.shares
                    : null;
                return (
                  <div
                    key={ev.sourceIndex}
                    className="flex flex-col gap-0.5 border-t border-border pt-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 print:pt-1.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-ink">
                        Share allotment:{' '}
                        <span className="font-semibold tabular-nums">
                          {ev.shares !== null
                            ? `${new Intl.NumberFormat('en-IN').format(ev.shares)} shares`
                            : 'Share count unavailable'}
                        </span>
                        {ev.raised?.exactRupees && (
                          <span className="tabular-nums [overflow-wrap:anywhere]">
                            {' '}· {formatInr(ev.raised.exactRupees)} raised
                          </span>
                        )}
                      </p>
                      <p className="text-[12.5px] text-ink-muted">
                        {implied !== null && Number.isFinite(implied)
                          ? `Implied ${formatInr(implied)} per share. Total post-allotment shares cannot be confirmed.`
                          : 'Total post-allotment shares cannot be confirmed from this dataset.'}
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] text-ink-muted tabular-nums">
                      {formatHumanDate(ev.filed.iso, 'short')}
                      {ev.id && (
                        <button
                          type="button"
                          onClick={(e) => onInspect(ev.sourceIndex, e.currentTarget)}
                          aria-label={`Inspect filing ${ev.id}`}
                          className="ml-2 cursor-pointer font-mono text-[11.5px] font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink print:no-underline print:text-ink-muted"
                        >
                          {ev.id}
                        </button>
                      )}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 4. Loan filings (always kept strictly separate — no outstanding balance) */}
        <div className="py-5 md:grid md:grid-cols-[200px_1fr] md:gap-8 md:py-6 print:grid print:grid-cols-[150px_1fr] print:gap-5 print:py-1.5">
          <h3 className="mb-3 font-sans text-[13px] font-semibold uppercase tracking-[0.06em] text-ink-muted md:mb-0">
            Loan Filings
          </h3>

          <div className="min-w-0">
            {dataset.loanFilings.length === 0 ? (
              <p className="text-[14px] text-ink-muted">No loan filings present in this dataset.</p>
            ) : (
              <>
                {/* Desktop/Tablet table */}
                <div className="hidden overflow-x-auto border border-border bg-surface sm:block">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <caption className="sr-only">
                      Separate loan registration and repayment filings with no combined balance
                    </caption>
                    <thead>
                      <tr className="border-b border-border bg-canvas text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        <th scope="col" className="py-2.5 pl-3 pr-2 print:py-1">Filing</th>
                        <th scope="col" className="px-2 py-2.5 print:py-1">Lender</th>
                        <th scope="col" className="px-2 py-2.5 text-right print:py-1">Amount (INR)</th>
                        <th scope="col" className="px-2 py-2.5 print:py-1">Filed Date</th>
                        <th scope="col" className="py-2.5 pl-2 pr-3 print:py-1">ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {dataset.loanFilings.map((loan) => (
                        <tr key={loan.sourceIndex}>
                          <th scope="row" className="whitespace-nowrap py-2.5 pl-3 pr-2 font-medium text-ink print:py-1">
                            {loan.form}
                          </th>
                          <td className="px-2 py-2.5 text-ink-body [overflow-wrap:anywhere] print:py-1">
                            {loan.lender ?? '—'}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right font-medium text-ink tabular-nums print:py-1">
                            {formatInr(loan.loanAmount?.exactRupees ?? loan.loanAmount?.inr)}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-ink-muted tabular-nums print:py-1">
                            {formatHumanDate(loan.filed.iso, 'short')}
                          </td>
                          <td className="whitespace-nowrap py-2.5 pl-2 pr-3 font-mono text-[11.5px] print:py-1">
                            {loan.id ? (
                              <button
                                type="button"
                                onClick={(e) => onInspect(loan.sourceIndex, e.currentTarget)}
                                aria-label={`Inspect filing ${loan.id}`}
                                className="cursor-pointer font-medium text-brand underline decoration-border-strong underline-offset-2 hover:text-ink print:no-underline print:text-ink-muted"
                              >
                                {loan.id}
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile stacked loan list (zero horizontal overflow) */}
                <ul className="divide-y divide-border border border-border bg-surface sm:hidden">
                  {dataset.loanFilings.map((loan) => (
                    <li key={loan.sourceIndex} className="px-3.5 py-3 text-[13px]">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-ink">{loan.form}</span>
                        {loan.id ? (
                          <button
                            type="button"
                            onClick={(e) => onInspect(loan.sourceIndex, e.currentTarget)}
                            aria-label={`Inspect filing ${loan.id}`}
                            className="cursor-pointer font-mono text-[11.5px] font-medium text-brand underline decoration-border-strong underline-offset-2 print:no-underline print:text-ink-muted"
                          >
                            {loan.id}
                          </button>
                        ) : (
                          <span className="font-mono text-[11.5px] text-ink-muted">—</span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span className="text-ink-body [overflow-wrap:anywhere]">
                          {loan.lender ?? '—'}
                        </span>
                        <span className="font-medium text-ink tabular-nums">
                          {formatInr(loan.loanAmount?.exactRupees ?? loan.loanAmount?.inr)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-ink-muted tabular-nums">
                        Filed {formatHumanDate(loan.filed.iso, 'short')}
                      </p>
                    </li>
                  ))}
                </ul>

                {unverifiedLoanIssues.map((issue) => {
                  const days = typeof issue.details?.daysBefore === 'number' ? issue.details.daysBefore : null;
                  const regDate = typeof issue.details?.registrationDate === 'string' ? formatHumanDate(issue.details.registrationDate) : null;
                  const repDate = typeof issue.details?.repaymentDate === 'string' ? formatHumanDate(issue.details.repaymentDate) : null;
                  return (
                    <div
                      key={issue.id}
                      className="mt-3.5 flex items-start gap-2.5 border-l-2 border-warning-icon pl-3.5 py-0.5 text-[13px] leading-relaxed text-warning-fg print:mt-2 print:text-[11.5px] print:leading-snug"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-icon" aria-hidden="true" />
                      <p className="min-w-0">
                        <strong className="font-semibold">Displayed separately — no balance calculated.</strong>{' '}
                        {days !== null && regDate && repDate
                          ? `The repayment filing (${repDate}) is dated ${days} days before the registration filing (${regDate}). There is no unique loan ID to confirm they are the same loan, and filing dates may differ from actual transaction dates.`
                          : 'There is no unique loan ID linking these filings, and filing dates may differ from actual transaction dates.'}
                      </p>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
