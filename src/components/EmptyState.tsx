import { AlertCircle, FileText } from 'lucide-react';

interface EmptyStateProps {
  variant: 'empty' | 'invalid';
  rawCount: number;
  invalidCount: number;
  disclaimer: string | null;
}

export function EmptyState({ variant, rawCount, invalidCount, disclaimer }: EmptyStateProps) {
  const isInvalid = variant === 'invalid';
  const Icon = isInvalid ? AlertCircle : FileText;

  return (
    <section className="py-16 sm:py-20" role="status">
      <div className="max-w-[54ch] border-l-2 border-control-border pl-5">
        <Icon
          className={`h-5 w-5 ${isInvalid ? 'text-issue-fg' : 'text-ink-muted'}`}
          aria-hidden="true"
        />
        <h1 className="mt-3 font-serif text-[24px] font-semibold leading-tight text-ink">
          {isInvalid ? 'No valid filings could be read' : 'No filings in this dataset'}
        </h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-ink-body">
          {isInvalid
            ? `All ${rawCount} raw entries (${invalidCount} flagged as invalid) are missing required identifiers or valid structure, so no company overview can be displayed.`
            : 'The supplied dataset contains zero filing records, so there is no company history or financial summary to show yet.'}
        </p>
        {disclaimer && (
          <p className="mt-4 text-[13px] text-ink-muted">
            Source note: “{disclaimer}”
          </p>
        )}
      </div>
    </section>
  );
}
